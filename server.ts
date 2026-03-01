import express from "express";
import { createServer as createViteServer } from "vite";
import { createServer } from "http";
import { Server } from "socket.io";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import hpp from "hpp";
import cors from "cors";
import xss from "xss";

import nodemailer from "nodemailer";

async function startServer() {
  const app = express();
  
  // Security Middlewares
  app.use(helmet({
    contentSecurityPolicy: false, // Disable CSP for development/preview compatibility
    crossOriginEmbedderPolicy: false
  }));
  app.use(cors());
  app.use(express.json({ limit: '10kb' })); // Limit body size
  
  // Custom XSS Protection Middleware for Express 5
  const xssMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const clean = (obj: any) => {
      if (!obj || typeof obj !== 'object') return;
      Object.keys(obj).forEach(key => {
        if (typeof obj[key] === 'string') {
          obj[key] = xss(obj[key]);
        } else if (typeof obj[key] === 'object') {
          clean(obj[key]);
        }
      });
    };

    if (req.body) clean(req.body);
    if (req.query) clean(req.query);
    if (req.params) clean(req.params);
    
    next();
  };
  app.use(xssMiddleware);

  app.use(hpp());

  // SQL Injection Detection Middleware
  const sqlInjectionDetector = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const sqlPattern = /(([^\w\s])|(\b(select|update|and|or|delete|insert|trancate|char|into|substr|ascii|declare|exec|count|master|into|drop|execute)\b))/i;
    const check = (value: any): boolean => {
      if (typeof value === 'string') {
        return sqlPattern.test(value);
      } else if (typeof value === 'object' && value !== null) {
        return Object.values(value).some(check);
      }
      return false;
    };

    if (check(req.query) || check(req.body) || check(req.params)) {
      return res.status(403).json({ error: "Potential SQL Injection detected" });
    }
    next();
  };
  app.use(sqlInjectionDetector);

  // Rate Limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
    message: "Too many requests from this IP, please try again after 15 minutes"
  });
  app.use("/api/", limiter);

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*", // Keep * for preview environment compatibility
      methods: ["GET", "POST"]
    }
  });

  const PORT = 3000;

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/notify-specialist", async (req, res) => {
    const { specialistId, specialistEmail, specialistName, requesterName, requestType, projectTitle } = req.body;

    if (!specialistEmail && !specialistId) {
      return res.status(400).json({ error: "Specialist identification is required" });
    }

    // Push Notification via Socket.io
    if (specialistId) {
      const sockets = userSockets.get(specialistId);
      if (sockets) {
        sockets.forEach(socketId => {
          io.to(socketId).emit("notification", {
            title: `Nueva solicitud de ${requestType}`,
            body: `Hola ${specialistName}, has recibido una nueva solicitud de ${requesterName}${projectTitle ? ` para el proyecto "${projectTitle}"` : ""}.`,
            type: requestType,
            requesterName
          });
        });
      }
    }

    // Email Notification
    // Check if SMTP is configured
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.warn("SMTP is not configured. Email notification skipped.");
      return res.json({ success: false, message: "SMTP not configured" });
    }

    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || "587"),
        secure: process.env.SMTP_PORT === "465",
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      const mailOptions = {
        from: process.env.SMTP_FROM || '"NewBank AI" <noreply@newbank.ai>',
        to: specialistEmail,
        subject: `Nueva solicitud de ${requestType} - NewBank AI`,
        text: `Hola ${specialistName},\n\nHas recibido una nueva solicitud de ${requestType} por parte de ${requesterName}${projectTitle ? ` para el proyecto "${projectTitle}"` : ""}.\n\nPor favor, ingresa a la aplicación para trabajar en ello.\n\nAtentamente,\nEl equipo de NewBank AI`,
        html: `
          <div style="font-family: sans-serif; padding: 20px; color: #333;">
            <h2 style="color: #2563eb;">Nueva solicitud de ${requestType}</h2>
            <p>Hola <strong>${specialistName}</strong>,</p>
            <p>Has recibido una nueva solicitud de <strong>${requestType}</strong> por parte de <strong>${requesterName}</strong>${projectTitle ? ` para el proyecto "<em>${projectTitle}</em>"` : ""}.</p>
            <p>Por favor, ingresa a la aplicación para revisar los detalles y trabajar en ello.</p>
            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; font-size: 12px; color: #666;">
              Atentamente,<br>
              <strong>El equipo de NewBank AI</strong>
            </div>
          </div>
        `,
      };

      await transporter.sendMail(mailOptions);
      res.json({ success: true, message: "Email sent successfully" });
    } catch (error) {
      console.error("Error sending email:", error);
      res.status(500).json({ error: "Failed to send email" });
    }
  });

  // Socket.io logic for Checkers and Notifications
  const rooms = new Map();
  const userSockets = new Map<string, Set<string>>();

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("identify", (userId) => {
      if (typeof userId !== "string") return;
      if (!userSockets.has(userId)) {
        userSockets.set(userId, new Set());
      }
      userSockets.get(userId)?.add(socket.id);
      console.log(`User ${userId} identified with socket ${socket.id}`);
    });

    socket.on("join-room", (roomId) => {
      if (typeof roomId !== "string" || roomId.length > 50) return;
      socket.join(roomId);
      console.log(`User ${socket.id} joined room ${roomId}`);
      
      const room = rooms.get(roomId) || { players: [], board: null, turn: 'red' };
      if (!room.players.includes(socket.id)) {
        if (room.players.length < 2) {
          room.players.push(socket.id);
          rooms.set(roomId, room);
        }
      }
      
      const playerColor = room.players[0] === socket.id ? 'red' : 'black';
      socket.emit("room-joined", { 
        playerColor, 
        board: room.board, 
        turn: room.turn,
        playersCount: room.players.length 
      });
      
      io.to(roomId).emit("player-count-update", room.players.length);
    });

    socket.on("move", ({ roomId, move }) => {
      if (typeof roomId !== "string" || !move || typeof move !== "object") return;
      const room = rooms.get(roomId);
      if (room) {
        room.board = move.newBoard;
        room.turn = move.nextTurn;
        socket.to(roomId).emit("opponent-move", move);
      }
    });

    socket.on("reset-game", (roomId) => {
      if (typeof roomId !== "string") return;
      const room = rooms.get(roomId);
      if (room) {
        room.board = null;
        room.turn = 'red';
        io.to(roomId).emit("game-reset");
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      
      // Remove from userSockets mapping
      userSockets.forEach((sockets, userId) => {
        if (sockets.has(socket.id)) {
          sockets.delete(socket.id);
          if (sockets.size === 0) {
            userSockets.delete(userId);
          }
        }
      });

      rooms.forEach((room, roomId) => {
        if (room.players.includes(socket.id)) {
          room.players = room.players.filter(id => id !== socket.id);
          if (room.players.length === 0) {
            rooms.delete(roomId);
          } else {
            io.to(roomId).emit("player-count-update", room.players.length);
          }
        }
      });
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("*", (req, res) => {
      res.sendFile("index.html", { root: "dist" });
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
