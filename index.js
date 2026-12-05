import express from "express";
import "dotenv/config";
import { MongoClient, ObjectId } from "mongodb";
import cors from "cors";
import { createRemoteJWKSet, jwtVerify } from "jose";

const port = process.env.PORT || 8000;
const app = express();

app.use(cors({
  origin:["http://localhost:3000", "https://assignment-08-client-six.vercel.app"],
  credentials: true
}));
app.use(express.json());

const client = new MongoClient(process.env.MONGODB_URI);
 const db = client.db("winteraid");
  const eventCollection = db.collection("events");


async function connectToMongoDB() {
  try {
    if (!eventCollection) {
      console.log("Connecting to MongoDB...");
      await client.connect();
      console.log("MongoDB Connected Successfully!");
      const db = client.db("winteraid");
      eventCollection = db.collection("events");
    }
    return eventCollection;
  } catch (err) {
    console.error("MongoDB Connection Error:", err);
    throw err;
  }
}

// app.use(async (req, res, next) => {
//   try {
//     // await connectToMongoDB();
//     next();
//   } catch (error) {
//     res.status(500).json({ error: "Database connection failed" });
//   }
// });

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
    console.error("Token Verification Error:", error.message);
    return res.status(401).send({ msg: "Invalid Token!" });
  }
};

// ---------------- EVENT ROUTES ----------------

// 1. GET ALL EVENTS (Public)
app.get("/events", async (req, res) => {
  try {
    const events = await eventCollection.find().sort({ createdAt: -1 }).toArray();
    res.send(events);
  } catch (err) {
    res.status(500).send({ message: "Failed to fetch events" });
  }
});

// 2. GET SINGLE EVENT BY ID (Public)
app.get("/events/:id", async (req, res) => {
  try {
    const eventId = req.params.id;
    
    if (!ObjectId.isValid(eventId)) {
      return res.status(400).send({ message: "Invalid Event ID" });
    }

    const event = await eventCollection.findOne({ _id: new ObjectId(eventId) });
    if (!event) return res.status(404).send({ message: "Event not found" });
    
    res.send(event);
  } catch (err) {
    res.status(500).send({ message: "Failed to fetch event" });
  }
});

// 3. CREATE EVENT (Protected)
app.post("/events", verifyToken, async (req, res) => {
  try {
    const data = req.body;
    
    const newEvent = {
      ...data,
      creatorEmail: req.user.email, 
      creatorName: req.user.name || "WinterAid User",
      createdAt: new Date(),
      participants: [] 
    };

    const result = await eventCollection.insertOne(newEvent);
    res.send(result);
  } catch (error) {
    console.error("Error creating event:", error);
    res.status(500).send({ message: "Failed to create event", error: error.message });
  }
});

// 4. JOIN EVENT (Protected)
app.post("/events/:id/join", verifyToken, async (req, res) => {
  try {
    const eventId = req.params.id;
    const userEmail = req.user.email;

    if (!ObjectId.isValid(eventId)) {
      return res.status(400).send({ message: "Invalid Event ID" });
    }

    const event = await eventCollection.findOne({ _id: new ObjectId(eventId) });
    if (!event) return res.status(404).send({ message: "Event not found" });

    if (event.creatorEmail === userEmail) {
      return res.status(403).send({ message: "You cannot join your own event!" });
    }

    if (event.participants && event.participants.includes(userEmail)) {
      return res.status(400).send({ message: "You have already joined this event!" });
    }

    await eventCollection.updateOne(
      { _id: new ObjectId(eventId) },
      { $push: { participants: userEmail } }
    );

    res.send({ message: "Successfully joined the event!" });
  } catch (err) {
    console.error("Join Error:", err);
    res.status(500).send({ message: "Failed to join event" });
  }
});

// 5. GET MY EVENTS (Protected)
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

// 6. GET MY JOINED EVENTS (Protected)
app.get("/my-joined-events", verifyToken, async (req, res) => {
  try {
    const userEmail = req.user.email;
    
    const events = await eventCollection
      .find({ participants: userEmail }) 
      .sort({ createdAt: -1 })
      .toArray();
      
    res.send(events);
  } catch (err) {
    console.error("Joined Events Error:", err);
    res.status(500).send({ message: "Failed to fetch joined events" });
  }
});

// 7. UPDATE EVENT (Protected)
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

    const { _id, participants, ...updateData } = req.body;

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

// 8. DELETE EVENT (Protected)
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
 
  app.listen(port, () => {
    console.log(`amar server chole ${port}`);
  });




// ✅ Vercel-এর জন্য শুধু export default app; (app.listen নেই)
export default app;