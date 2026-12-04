import express from "express";
import "dotenv/config";
import { MongoClient, ObjectId } from "mongodb";
import cors from "cors";
import { createRemoteJWKSet, jwtVerify } from "jose";

const app = express();

// CORS কনফিগারেশন একটু স্পেসিফিক করা ভালো, যাতে কোনো এরর না আসে
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true
}));
app.use(express.json());

const port = process.env.PORT || 8000;

const client = new MongoClient(process.env.MONGODB_URI);
let eventCollection;

// Connect to MongoDB
async function connectToMongoDB() {
  try {
    if (!eventCollection) {
      await client.connect();
      const db = client.db("winteraid");
      eventCollection = db.collection("events");
    }
    return eventCollection;
  } catch (err) {
    console.error("MongoDB Connection Error:", err);
    throw err;
  }
}

app.use(async (req, res, next) => {
  try {
    await connectToMongoDB();
    next();
  } catch (error) {
    res.status(500).json({ error: "Database connection failed" });
  }
});

// JWT Middleware
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).send({ msg: "Unauthorized!" });

  const token = authHeader.split(" ")[1];
  if (!token) return res.status(401).send({ msg: "Unauthorized!" });

  const JWKS = createRemoteJWKSet(new URL(`${process.env.CLIENT_URL}/api/auth/jwks`));

  try {
    const { payload } = await jwtVerify(token, JWKS);
    req.user = payload; 
    next();
  } catch (error) {
    console.error("Token Verification Error:", error.message); // ডিবাগ করার জন্য
    return res.status(401).send({ msg: "Invalid Token!" });
  }
};

// ---------------- EVENT ROUTES ----------------

// 1. GET ALL EVENTS (Public - No token required)
app.get("/events", async (req, res) => {
  try {
    const events = await eventCollection.find().sort({ createdAt: -1 }).toArray();
    res.send(events);
  } catch (err) {
    res.status(500).send({ message: "Failed to fetch events" });
  }
});

// ✅ 2. GET SINGLE EVENT BY ID (Protected - Edit page er jonno joruri)
app.get("/events/:id", verifyToken, async (req, res) => {
  try {
    const eventId = req.params.id;
    
    // চেক করা হচ্ছে ID টি ভ্যালিড MongoDB ObjectId কিনা
    if (!ObjectId.isValid(eventId)) {
      return res.status(400).send({ message: "Invalid Event ID" });
    }

    const event = await eventCollection.findOne({ _id: new ObjectId(eventId) });
    if (!event) return res.status(404).send({ message: "Event not found" });
    
    // চেক করা হচ্ছে এই ইভেন্টটি লগইন করা ইউজারের কিনা
    if (event.creatorEmail !== req.user.email) {
      return res.status(403).send({ message: "You can only view your own events!" });
    }

    res.send(event);
  } catch (err) {
    res.status(500).send({ message: "Failed to fetch event" });
  }
});

// 3. CREATE EVENT (Protected) - ✅ Try-Catch Added
app.post("/events", verifyToken, async (req, res) => {
  try {
    const data = req.body;
    
    const newEvent = {
      ...data,
      creatorEmail: req.user.email, 
      creatorName: req.user.name || "WinterAid User",
      createdAt: new Date(),
    };

    const result = await eventCollection.insertOne(newEvent);
    res.send(result);
  } catch (error) {
    console.error("Error creating event:", error); // Terminally dekhar jonno
    res.status(500).send({ message: "Failed to create event", error: error.message });
  }
});

// 4. GET MY EVENTS (Protected)
app.get("/my-events", verifyToken, async (req, res) => {
  try {
    const events = await eventCollection
      .find({ creatorEmail: req.user.email })
      .sort({ createdAt: -1 })
      .toArray();
    res.send(events);
  } catch (err) {
    res.status(500).send({ message: "Failed to fetch your events" });
  }
});

// 5. UPDATE EVENT (Protected) - ✅ Fixed _id issue
app.put("/events/:id", verifyToken, async (req, res) => {
  try {
    const eventId = req.params.id;
    
    if (!ObjectId.isValid(eventId)) {
      return res.status(400).send({ message: "Invalid Event ID" });
    }

    const event = await eventCollection.findOne({ _id: new ObjectId(eventId) });
    if (!event) return res.status(404).send({ message: "Event not found" });
    
    if (event.creatorEmail !== req.user.email) {
      return res.status(403).send({ message: "You can only edit your own events!" });
    }

    // ✅ req.body থেকে _id বাদ দেওয়া হলো, নাহলে MongoDB error দিবে
    const { _id, ...updateData } = req.body;

    const result = await eventCollection.updateOne(
      { _id: new ObjectId(eventId) },
      { $set: updateData }
    );
    res.send(result);
  } catch (err) {
    console.error("Update Error:", err);
    res.status(500).send({ message: "Failed to update event" });
  }
});

// 6. DELETE EVENT (Protected)
app.delete("/events/:id", verifyToken, async (req, res) => {
  try {
    const eventId = req.params.id;
    
    if (!ObjectId.isValid(eventId)) {
      return res.status(400).send({ message: "Invalid Event ID" });
    }

    const event = await eventCollection.findOne({ _id: new ObjectId(eventId) });
    if (!event) return res.status(404).send({ message: "Event not found" });
    
    if (event.creatorEmail !== req.user.email) {
      return res.status(403).send({ message: "You can only delete your own events!" });
    }

    const result = await eventCollection.deleteOne({ _id: new ObjectId(eventId) });
    res.send(result);
  } catch (err) {
    res.status(500).send({ message: "Failed to delete event" });
  }
});

// Start Server
if (process.env.NODE_ENV !== "production") {
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

export default app;