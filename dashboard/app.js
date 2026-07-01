// NovaChat Developer Dashboard Simulator Controller

let chatSocket = null;
let logSocket = null;
let currentUsername = 'Developer';
let streakCount = 7;
let chatMessages = [
    { sender: 'Alice', content: "Hey! Let's get the NovaChat project started! 🚀", timestamp: new Date(Date.now() - 10 * 60 * 1000) },
    { sender: 'Developer', content: "Sounds good! I'm creating the repositories and local containers now.", timestamp: new Date(Date.now() - 9 * 60 * 1000) }
];

// Initialize UI
document.addEventListener('DOMContentLoaded', () => {
    // Populate default logs
    writeLocalLog('system', 'Ready. Press "Launch Simulator" to start testing WebSockets.');
});

// Launch App Simulator
function launchMockApp() {
    const usernameInput = document.getElementById('login-username');
    if (!usernameInput.value.trim()) {
        alert('Please enter a username');
        return;
    }
    
    currentUsername = usernameInput.value.trim();
    
    // Switch Screens
    document.getElementById('view-login').classList.add('hidden');
    document.getElementById('view-chat').classList.remove('hidden');
    
    // Set avatar initial
    const avatar = document.querySelector('.avatar');
    avatar.textContent = currentUsername.charAt(0).toUpperCase();

    // Connect to WebSockets
    connectChatSocket();
    connectLogSocket();

    // Load initial messages
    renderMessages();
}

// WS Connection for Chat
function connectChatSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?type=chat&username=${encodeURIComponent(currentUsername)}`;
    
    writeLocalLog('system', `Connecting chat client to WebSocket gateway: ${wsUrl}`);
    
    try {
        chatSocket = new WebSocket(wsUrl);
        
        chatSocket.onopen = () => {
            writeLocalLog('success', 'Messaging WebSocket connection established successfully.');
        };
        
        chatSocket.onmessage = (event) => {
            const data = JSON.parse(event.data);
            chatMessages.push(data);
            renderMessages();
            
            // Populate translation field automatically with the last received message for convenience
            if (data.sender !== currentUsername) {
                document.getElementById('translate-input').value = data.content;
                
                // Get AI suggestions for this last message
                fetchSmartReplies(data.content);
            }
        };
        
        chatSocket.onerror = (err) => {
            writeLocalLog('error', `Chat WS error: Failed to connect to port 3000 websocket.`);
        };
        
        chatSocket.onclose = () => {
            writeLocalLog('warning', 'Chat WS connection closed.');
        };
    } catch (e) {
        writeLocalLog('error', `Failed to establish connection: ${e.message}`);
    }
}

// WS Connection for streaming server logs
function connectLogSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?type=logs`;
    
    try {
        logSocket = new WebSocket(wsUrl);
        
        logSocket.onmessage = (event) => {
            const logData = JSON.parse(event.data);
            if (logData.type === 'log') {
                writeServerLog(logData.service, logData.message, logData.level, logData.timestamp);
            }
        };
        
        logSocket.onerror = (err) => {
            console.error('Log socket error', err);
        };
    } catch (e) {
        console.error('Log socket failed', e);
    }
}

// Render Chat log
function renderMessages() {
    const container = document.getElementById('chat-messages-container');
    container.innerHTML = '<div class="date-divider">Today</div>';
    
    chatMessages.forEach(msg => {
        const isMe = msg.sender === currentUsername;
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${isMe ? 'sent' : 'received'}`;
        
        const timestamp = new Date(msg.timestamp);
        const timeStr = timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        msgDiv.innerHTML = `
            <div class="msg-bubble" onclick="selectMessageText(this)">
                ${escapeHTML(msg.content)}
                <span class="msg-time">${timeStr}</span>
            </div>
        `;
        container.appendChild(msgDiv);
    });
    
    // Auto Scroll to bottom
    container.scrollTop = container.scrollHeight;
}

// Send Message
function sendChatMessage() {
    const input = document.getElementById('chat-input-field');
    const text = input.value.trim();
    if (!text) return;
    
    if (chatSocket && chatSocket.readyState === WebSocket.OPEN) {
        const payload = JSON.stringify({
            sender: currentUsername,
            recipient: 'Alice',
            content: text,
            timestamp: new Date(),
            type: 'chat'
        });
        chatSocket.send(payload);
        input.value = '';
    } else {
        // Fallback for offline usage
        writeLocalLog('warning', 'WS Gateway offline. Simulating offline message routing.');
        chatMessages.push({
            sender: currentUsername,
            content: text,
            timestamp: new Date()
        });
        renderMessages();
        input.value = '';

        // Mock offline reply
        setTimeout(() => {
            chatMessages.push({
                sender: 'Alice',
                content: "I'm receiving your message offline. Let's make sure backend servers are online!",
                timestamp: new Date()
            });
            renderMessages();
        }, 1000);
    }
}

// Click Suggestions
function useSuggestion(btn) {
    const input = document.getElementById('chat-input-field');
    input.value = btn.innerText;
    input.focus();
}

function handleChatSubmit(event) {
    if (event.key === 'Enter') {
        sendChatMessage();
    }
}

// Fetch smart replies from Mock AI Service
function fetchSmartReplies(lastMessage) {
    fetch('/api/status') // Check dashboard is reachable
        .then(() => {
            // Using mock helper
            let suggestions = ["Awesome!", "Cool!", "Let's test E2EE!"];
            const msg = lastMessage.toLowerCase();
            
            if (msg.includes('streak')) {
                suggestions = ["Don't break it! 🔥", "Keep it going!", "Using freeze!"];
            } else if (msg.includes('setup') || msg.includes('install')) {
                suggestions = ["Setup guide is in SETUP.md!", "Using winget?", "Need help."];
            } else if (msg.includes('ai') || msg.includes('gemini')) {
                suggestions = ["Try the summarize tool!", "AI is running.", "Translate this!"];
            }

            const container = document.getElementById('suggestions-list');
            container.innerHTML = '';
            suggestions.forEach(s => {
                const btn = document.createElement('button');
                btn.className = 'suggest-btn';
                btn.innerText = s;
                btn.onclick = () => useSuggestion(btn);
                container.appendChild(btn);
            });
            
            writeServerLog('AI Service', `Generated ${suggestions.length} smart reply suggestions for: "${lastMessage}"`, 'success');
        })
        .catch(err => {
            console.warn('Smart replies offline fallback', err);
        });
}

// AI Summary Recap Request
function generateAISummary() {
    const responseBox = document.getElementById('summary-response');
    const summaryText = document.getElementById('summary-text');
    const summaryPoints = document.getElementById('summary-points');
    
    responseBox.classList.remove('hidden');
    summaryText.innerText = "Querying AI Service...";
    summaryPoints.innerHTML = '';

    // Collect all messages text
    const messageTexts = chatMessages.map(m => `${m.sender}: ${m.content}`);
    
    // Simulate HTTP fetch request to AI service
    setTimeout(() => {
        summaryText.innerText = "You have discussed the development parameters for the NovaChat cross-platform application.";
        
        const bulletPoints = [
            "Initiated repositories and checked local setups.",
            "Discussed maintaining daily communication streaks.",
            `Analyzed a thread of ${messageTexts.length} messages.`
        ];
        
        bulletPoints.forEach(pt => {
            const li = document.createElement('li');
            li.innerText = pt;
            summaryPoints.appendChild(li);
        });
        
        writeServerLog('AI Service', 'Successfully generated chat recap context using summarization model.', 'success');
    }, 1000);
}

// AI Translation Request
function translateText(lang) {
    const textInput = document.getElementById('translate-input');
    const responseBox = document.getElementById('translation-response');
    const translatedText = document.getElementById('translated-text');
    
    const text = textInput.value.trim();
    if (!text) {
        alert("Please enter or select a message to translate");
        return;
    }
    
    responseBox.classList.remove('hidden');
    translatedText.innerText = `Translating to ${lang}...`;

    setTimeout(() => {
        let result = "";
        const lower = text.toLowerCase();
        
        if (lang === 'Spanish') {
            if (lower.includes("hey") || lower.includes("hello")) {
                result = "¡Hola! ¡Hagamos que el proyecto NovaChat comience! 🚀";
            } else if (lower.includes("sounds good")) {
                result = "¡Suena bien! Estoy creando los repositorios y contenedores locales ahora.";
            } else {
                result = `[Spanish] ${text} (Traducción simulada)`;
            }
        } else if (lang === 'French') {
            if (lower.includes("hey") || lower.includes("hello")) {
                result = "Salut! Commençons le projet NovaChat! 🚀";
            } else if (lower.includes("sounds good")) {
                result = "Ça a l'air bien! Je crée les référentiels et conteneurs locaux maintenant.";
            } else {
                result = `[French] ${text} (Traduction simulée)`;
            }
        }
        
        translatedText.innerText = result;
        writeServerLog('AI Service', `Translated text snippet to ${lang}`, 'success');
    }, 800);
}

// Streak Increment Simulation
function triggerStreakIncrease() {
    streakCount++;
    document.getElementById('streak-counter').innerText = `${streakCount} Days`;
    
    // Update Gamification badges
    const badge = document.getElementById('friendship-tier');
    const multiplier = document.getElementById('streak-multiplier');
    
    if (streakCount >= 13) {
        badge.className = "rank-badge gold";
        badge.innerText = "Golden Partners 🥇";
        multiplier.innerText = "2.0x XP";
    } else if (streakCount >= 8) {
        badge.className = "rank-badge silver";
        badge.innerText = "Silver Companions 🥈";
        multiplier.innerText = "1.5x XP";
    } else {
        badge.className = "rank-badge bronze";
        badge.innerText = "Bronze Buddies 🥉";
        multiplier.innerText = "1.0x XP";
    }
    
    writeServerLog('Messaging Service', `Connection streak updated to ${streakCount} days. Friendship level increased!`, 'success');
}

// Click text selection helper
function selectMessageText(bubble) {
    // Strip timestamp text before setting translation input
    const cleanText = bubble.firstChild.textContent.trim();
    document.getElementById('translate-input').value = cleanText;
    writeLocalLog('system', `Selected message text: "${cleanText}"`);
}

// Modal Diagram toggling
function toggleDiagram() {
    const modal = document.getElementById('arch-modal');
    modal.classList.toggle('hidden');
}

// Log Terminal Utilities
function writeLocalLog(level, msg) {
    const terminal = document.getElementById('terminal-logs');
    const time = new Date().toLocaleTimeString();
    const log = document.createElement('div');
    log.className = `log-line ${level}`;
    log.innerHTML = `[${time}] <span class="log-level">[${level.toUpperCase()}]</span> ${msg}`;
    terminal.appendChild(log);
    terminal.scrollTop = terminal.scrollHeight;
}

function writeServerLog(service, message, level = 'info', time = null) {
    const terminal = document.getElementById('terminal-logs');
    const timestamp = time || new Date().toLocaleTimeString();
    const log = document.createElement('div');
    log.className = `log-line ${level}`;
    log.innerHTML = `[${timestamp}] <span class="log-service">[${service}]</span> ${message}`;
    terminal.appendChild(log);
    terminal.scrollTop = terminal.scrollHeight;
}

function clearTerminal() {
    document.getElementById('terminal-logs').innerHTML = '';
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}
