package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"
)

type SmartReplyRequest struct {
	LastMessage string   `json:"last_message"`
	Context     []string `json:"context,omitempty"`
}

type SmartReplyResponse struct {
	Suggestions []string `json:"suggestions"`
}

type TranslateRequest struct {
	Text           string `json:"text"`
	TargetLanguage string `json:"target_lang"`
}

type TranslateResponse struct {
	TranslatedText string `json:"translated_text"`
}

type RecapRequest struct {
	Messages []string `json:"messages"`
}

type RecapResponse struct {
	Summary   string   `json:"summary"`
	KeyPoints []string `json:"key_points"`
}

func smartReplyHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req SmartReplyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	// Simple rule-based suggestion generator (Mocking AI)
	msg := strings.ToLower(strings.TrimSpace(req.LastMessage))
	var suggestions []string

	if strings.Contains(msg, "hello") || strings.Contains(msg, "hi") || strings.Contains(msg, "hey") {
		suggestions = []string{"Hey there! How's it going?", "Hello! What are you up to today?", "Hi! Good to hear from you."}
	} else if strings.Contains(msg, "how are you") || strings.Contains(msg, "how's it going") {
		suggestions = []string{"I'm doing great, thanks for asking! You?", "Pretty good! How about you?", "Doing well! Ready to build some cool apps today."}
	} else if strings.Contains(msg, "streak") || strings.Contains(msg, "streak freeze") {
		suggestions = []string{"Wow, our streak is getting high!", "Let's make sure we don't break our streak today!", "Using a streak freeze would save us."}
	} else if strings.Contains(msg, "lunch") || strings.Contains(msg, "dinner") || strings.Contains(msg, "eat") {
		suggestions = []string{"Sounds good! Where are we going?", "I'm down for whatever! Ramen maybe?", "Let's order some food."}
	} else {
		suggestions = []string{"Sounds good!", "Awesome! Let me know if you need help.", "Got it. Let's do that."}
	}

	log.Printf("[AI] Generated %d smart replies for message: %q\n", len(suggestions), req.LastMessage)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(SmartReplyResponse{Suggestions: suggestions})
}

func translateHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req TranslateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	target := strings.ToLower(req.TargetLanguage)
	translated := req.Text

	// Basic mock translations
	if target == "spanish" || target == "es" {
		if strings.ToLower(req.Text) == "hello, how are you?" {
			translated = "Hola, ¿cómo estás?"
		} else {
			translated = "[Spanish] " + req.Text + " (Mocked Translation)"
		}
	} else if target == "french" || target == "fr" {
		if strings.ToLower(req.Text) == "hello, how are you?" {
			translated = "Bonjour, comment ça va?"
		} else {
			translated = "[French] " + req.Text + " (Mocked Translation)"
		}
	} else {
		translated = fmt.Sprintf("[%s] %s (Mocked Translation)", req.TargetLanguage, req.Text)
	}

	log.Printf("[AI] Translated text: %q to language: %s\n", req.Text, req.TargetLanguage)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(TranslateResponse{TranslatedText: translated})
}

func summarizeHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req RecapRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	// Create a mock recap
	msgCount := len(req.Messages)
	summary := "You had a friendly conversation discussing project setups and daily schedules."
	keyPoints := []string{
		"Discussed setting up the development tools.",
		"Checked in on daily progress.",
		fmt.Sprintf("Exchanged a total of %d messages over the last session.", msgCount),
	}

	if msgCount == 0 {
		summary = "No message history available to summarize yet. Start chatting to generate a summary!"
		keyPoints = []string{}
	}

	log.Printf("[AI] Generated conversation recap for %d messages\n", msgCount)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(RecapResponse{
		Summary:   summary,
		KeyPoints: keyPoints,
	})
}

// NOTE: To implement the real Gemini API:
// 1. Install Gemini SDK: `go get github.com/google/generative-ai-go/genai`
// 2. Load API key from environment: `ctx := context.Background(); client, err := genai.NewClient(ctx, option.WithAPIKey(os.Getenv("GEMINI_API_KEY")))`
// 3. Request a response: `model := client.GenerativeModel("gemini-1.5-flash"); resp, err := model.GenerateContent(ctx, genai.Text("Prompt goes here"))`
// We've laid the groundwork for this logic below.
func callGeminiAPI(apiKey string, prompt string) (string, error) {
	// A simple REST call structure as a lightweight backup to the official Go SDK
	url := fmt.Sprintf("https://generativevaluerequest.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=%s", apiKey)
	requestBody, _ := json.Marshal(map[string]interface{}{
		"contents": []interface{}{
			map[string]interface{}{
				"parts": []interface{}{
					map[string]interface{}{
						"text": prompt,
					},
				},
			},
		},
	})

	resp, err := http.Post(url, "application/json", bytes.NewBuffer(requestBody))
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("gemini api returned status %s", resp.Status)
	}

	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)

	// Traverse response object schema to extract generated text
	// (Simplified for illustration; error check paths in production)
	candidates, ok := result["candidates"].([]interface{})
	if !ok || len(candidates) == 0 {
		return "", fmt.Errorf("no candidates found in response")
	}
	candidate := candidates[0].(map[string]interface{})
	content := candidate["content"].(map[string]interface{})
	parts := content["parts"].([]interface{})
	part := parts[0].(map[string]interface{})
	text := part["text"].(string)

	return text, nil
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/ai/smart-reply", smartReplyHandler)
	mux.HandleFunc("/api/ai/translate", translateHandler)
	mux.HandleFunc("/api/ai/summarize", summarizeHandler)

	// Simple CORS middleware for developer dashboards
	corsMux := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}
		mux.ServeHTTP(w, r)
	})

	port := ":8083"
	fmt.Printf("🤖 NovaChat AI Service running on http://localhost%s\n", port)
	if err := http.ListenAndServe(port, corsMux); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
