package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/redis/go-redis/v9"
)

type Message struct {
	Sender    string    `json:"sender"`
	Recipient string    `json:"recipient"`
	Content   string    `json:"content"`
	Timestamp time.Time `json:"timestamp"`
	Type      string    `json:"type"` // "chat", "streak_update", "ping"
}

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true // Allow all connections for dev
	},
}

// Client represents a connected user
type Client struct {
	conn     *websocket.Conn
	username string
}

type MessageHub struct {
	clients    map[string]*Client
	broadcast  chan Message
	register   chan *Client
	unregister chan *Client
	mu         sync.Mutex
	rdb        *redis.Client
}

func newHub() *MessageHub {
	rdb := redis.NewClient(&redis.Options{
		Addr: "localhost:6379",
	})

	// Test connection to Redis with short timeout
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	_, err := rdb.Ping(ctx).Result()
	if err != nil {
		log.Println("⚠️ Redis not reachable. Falling back to in-memory single-node broadcast.")
		rdb = nil
	} else {
		log.Println("🔌 Connected to Redis Pub/Sub successfully.")
	}

	return &MessageHub{
		clients:    make(map[string]*Client),
		broadcast:  make(chan Message),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		rdb:        rdb,
	}
}

func (h *MessageHub) run() {
	// If Redis is active, subscribe to message channel in background
	if h.rdb != nil {
		go func() {
			pubsub := h.rdb.Subscribe(context.Background(), "novachat_messages")
			defer pubsub.Close()

			for {
				msg, err := pubsub.ReceiveMessage(context.Background())
				if err != nil {
					log.Printf("Redis Pub/Sub error: %v\n", err)
					break
				}

				var chatMsg Message
				if err := json.Unmarshal([]byte(msg.Payload), &chatMsg); err == nil {
					h.sendToLocalClient(chatMsg)
				}
			}
		}()
	}

	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client.username] = client
			h.mu.Unlock()
			log.Printf("[Hub] Client registered: %s\n", client.username)

		case client := <-h.unregister:
			h.mu.Lock()
			if _, exists := h.clients[client.username]; exists {
				delete(h.clients, client.username)
				client.conn.Close()
				log.Printf("[Hub] Client unregistered: %s\n", client.username)
			}
			h.mu.Unlock()

		case msg := <-h.broadcast:
			if h.rdb != nil {
				// Publish message to Redis channel so other nodes receive it
				payload, _ := json.Marshal(msg)
				h.rdb.Publish(context.Background(), "novachat_messages", payload)
			} else {
				// Fallback: direct routing to local clients
				h.sendToLocalClient(msg)
			}
		}
	}
}

func (h *MessageHub) sendToLocalClient(msg Message) {
	h.mu.Lock()
	defer h.mu.Unlock()

	// If there's a specific recipient, route it to them
	if msg.Recipient != "" {
		if client, ok := h.clients[msg.Recipient]; ok {
			client.conn.WriteJSON(msg)
		}
		// Also write to sender to confirm receipt (in actual app, this is handled on websocket or ack)
		if client, ok := h.clients[msg.Sender]; ok {
			client.conn.WriteJSON(msg)
		}
		return
	}

	// Otherwise, broadcast to all users
	for _, client := range h.clients {
		err := client.conn.WriteJSON(msg)
		if err != nil {
			log.Printf("Error writing to client %s: %v\n", client.username, err)
			client.conn.Close()
			delete(h.clients, client.username)
		}
	}
}

func wsHandler(hub *MessageHub, w http.ResponseWriter, r *http.Request) {
	username := r.URL.Query().Get("username")
	if username == "" {
		http.Error(w, "Username parameter is required", http.StatusBadRequest)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Upgrade error: %v\n", err)
		return
	}

	client := &Client{conn: conn, username: username}
	hub.register <- client

	// Listen for messages from this client
	go func() {
		defer func() {
			hub.unregister <- client
		}()

		for {
			_, messageType, err := conn.ReadMessage()
			if err != nil {
				log.Printf("Read error for %s: %v\n", username, err)
				break
			}

			var msg Message
			if err := json.Unmarshal(messageType, &msg); err != nil {
				log.Printf("JSON unmarshal error: %v\n", err)
				continue
			}

			msg.Sender = username
			msg.Timestamp = time.Now()
			if msg.Type == "" {
				msg.Type = "chat"
			}

			log.Printf("[WS] Message from %s to %s: %s\n", msg.Sender, msg.Recipient, msg.Content)
			hub.broadcast <- msg
		}
	}()
}

func main() {
	hub := newHub()
	go hub.run()

	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		wsHandler(hub, w, r)
	})

	port := ":8082"
	fmt.Printf("💬 NovaChat Messaging Service running on ws://localhost%s/ws\n", port)
	if err := http.ListenAndServe(port, nil); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
