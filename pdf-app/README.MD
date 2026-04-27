# MongoDB BinData PDF Tester

A lightweight Node.js application demonstrating how to store, retrieve, and reconstruct PDF files natively in MongoDB using `BinData` (the `Binary` BSON type). This project is built to track database I/O performance (latency) and includes an auto-incrementing sequence for document IDs.

---

## 🛠 Tech Stack

* **Backend:** Node.js, Express.js
* **Database:** MongoDB Atlas-Local (v8.0)
* **File Handling:** Multer (Memory Storage)
* **Infrastructure:** Docker & Docker Compose

---

## 📁 Project Structure

```text
project-folder/
├── docker-compose.yml       # Defines the API and MongoDB Atlas-Local services
├── Dockerfile               # Node.js API container configuration
├── package.json             # Node.js dependencies
├── server.js                # Express API backend and MongoDB connection logic
└── public/
    └── index.html           # Simple frontend UI for testing uploads and retrievals