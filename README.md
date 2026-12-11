# CorePlusChat

Real-time chat, media sharing, and voice/video calling web application built with Node.js, Express, and Socket.IO.

## Project Structure

```text
├── server.js
├── package.json
├── README.md
└── public/
    ├── index.html
    ├── style.css
    └── app.js
```

## Features

* **Session & Sync:** Server-side session handling, single active session support, and real-time state updates.
* **Messaging:** Text messages, replies, reactions, message editing, forwarding, and read/delivery indicators.
* **Media & Location:** Voice notes, images, videos, documents, and location sharing.
* **Calls:** Voice and video call signaling with audio/video controls.

## Deployment

### Render (Realtime Backend & Web Service)
* **Build Command:** `npm install`
* **Start Command:** `node server.js`

### Vercel (Frontend / Static Hosting)
* Connect the repository and configure build/routing settings as needed for static/web assets.
