# Firebase Setup Guide

## Demo Mode vs. Live Firebase
By default, **Organise Water** runs in **Local Demo Adapter** mode (`localStorage` + `BroadcastChannel` cross-tab sync) if Firebase environment variables are not set. The UI explicitly displays whether it is using the Local Demo Adapter or a connected Firebase project.

## Connecting to Firebase (Optional)
1. Create a Firebase project in the Firebase Console.
2. Enable **Authentication** (Email/Password) and **Cloud Firestore**.
3. Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials:
   ```env
   VITE_FIREBASE_API_KEY=your_api_key
   VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your_project_id
   VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   VITE_FIREBASE_APP_ID=your_app_id
   ```
4. Deploy the included security rules and composite indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
5. Never commit `.env.local` or service account keys to source control.
