import express from "express";
import "dotenv/config";
import { MongoClient , ObjectId } from "mongodb";


const app = express();

const port = 8000;


const client = new MongoClient(process.env.MONGODB_URI);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

const connectedClient = await connectToMongoDB();
const db = connectedClient.db('simpleCrudDB');
const userCollection = db.collection('users');




app.get("/", (req, res) => {
  res.send("Hello World from PH..");
});

app.post("/users", async(req, res) => {
  const data = req.body;
  const result = userCollection.insertOne(data)
  res.send(result);

});

app.get("/products", async (req, res) => {
  const products = await productCollection.find().toArray();
  res.send(products);
});

app.get("/product/:id", async (req, res) => {
  const id = req.params.id;
  const product = await productCollection.findOne({
    _id: new ObjectId(id),
  });
  res.send(product);
});

app.patch("/product/:id", async (req, res) => {
  const id = req.params.id;
  const updatedData = req.body;

  const result = await productCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: updatedData }
  );
  res.send(result);
});

app.delete("/product/:id", async (req, res) => {
  const id = req.params.id;
  const result = await productCollection.deleteOne({
    _id: new ObjectId(id),
  });
  res.send(result);
});



app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
