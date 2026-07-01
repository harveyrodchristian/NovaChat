# NovaChat Setup Guide (Windows)

Welcome to the **NovaChat** setup guide. Since your system currently has Node.js and npm installed, but lacks Go, Flutter, and Docker, follow this guide to install all required dependencies and boot up the platform.

---

## 🛠️ Step 1: Install Missing Prerequisites

You can install all prerequisites manually or using the Windows Package Manager (`winget`) via PowerShell as Administrator.

### Option A: Install via Winget (Recommended)
Open **PowerShell as Administrator** and run:
```powershell
# Install Go (Golang)
winget install GoLang.Go

# Install Git (Required for Flutter)
winget install Git.Git

# Install Docker Desktop (For Postgres, Redis, Elasticsearch)
winget install Docker.DockerDesktop
```
*Note: Restart your terminal/computer after these commands finish so that new environment variables are loaded.*

---

### Option B: Manual Installation

#### 1. Go (Golang)
1. Go to [go.dev/dl](https://go.dev/dl/) and download the Windows MSI installer.
2. Run the installer (accepting defaults, which installs Go to `C:\Program Files\Go`).
3. Verify by opening a new PowerShell window and running `go version`.

#### 2. Docker Desktop
1. Go to [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/) and download the Windows installer.
2. Run the installer and ensure **WSL 2 backend** is checked (recommended for performance).
3. Restart your computer when prompted.
4. Launch Docker Desktop and accept the terms of service.

#### 3. Flutter SDK
1. Download the latest stable Flutter bundle from [flutter.dev/docs/get-started/install/windows](https://docs.flutter.dev/get-started/install/windows).
2. Extract the zip file and place the `flutter` folder in a permanent location (e.g., `C:\src\flutter`).
   - ⚠️ *Do not install Flutter in a path that contains spaces or requires elevated privileges (like `C:\Program Files`).*
3. Update your User PATH environment variable:
   - Search for "env" in the Windows Search Bar and click **Edit the system environment variables**.
   - Click **Environment Variables...**.
   - Under **User variables**, select `Path` and click **Edit...**.
   - Click **New** and add the absolute path: `C:\src\flutter\bin`.
   - Click **OK** on all windows.
4. Open a new PowerShell terminal and run:
   ```powershell
   flutter doctor
   ```
   Follow the prompts in `flutter doctor` to install any missing platform dependencies (like Android Studio for Android, or Visual Studio for Windows desktop development).

---

## 🗄️ Step 2: Spin Up Infrastructure Databases

Once Docker Desktop is running, open a terminal in the root directory `NovaChat/` and run:

```powershell
docker-compose up -d
```

This downloads and launches the following containers in the background:
- **PostgreSQL** on port `5432` (Relational data & streaks)
- **Redis** on port `6379` (WebSockets pub/sub and caching)
- **Elasticsearch** on port `9200` (Fast search capability)

Verify they are running by checking Docker Desktop or using:
```powershell
docker ps
```

---

## ⚙️ Step 3: Run the Backend Microservices (Go)

NovaChat uses a Go workspace mono-repo structure. Navigate to the `backend/` directory to run services:

```powershell
cd backend
```

You can run individual services concurrently in separate terminals:

```powershell
# Run Authentication Service
go run services/auth/main.go

# Run Real-time Messaging Service
go run services/messaging/main.go

# Run AI Assistant & Summary Service
go run services/ai/main.go
```

---

## 📱 Step 4: Run the Frontend (Flutter)

Ensure you have a simulator running (Android Emulator or iOS Simulator) or are running on Web/Windows:

1. Navigate to the frontend directory:
   ```powershell
   cd frontend
   ```
2. Retrieve the Flutter packages:
   ```powershell
   flutter pub get
   ```
3. Run the application:
   ```powershell
   flutter run
   ```
   *Select the target device (e.g., `1` for Chrome, `2` for Windows Desktop, or your connected phone).*

---

## ⚡ Step 5: Immediate Play: Interactive Web Simulator & Dev Control Panel

While you are setting up Go, Flutter, and Docker, you can run the interactive mock system **immediately** using your current Node/npm installation.

1. Navigate to the dashboard directory:
   ```powershell
   cd dashboard
   ```
2. Start the mock server:
   ```powershell
   node server.js
   ```
3. Open your browser and navigate to:
   ```
   http://localhost:3000
   ```

Here, you can simulate real-time chat, test the AI Assistant features, review Connection Streaks visual updates, and inspect system log simulators!
