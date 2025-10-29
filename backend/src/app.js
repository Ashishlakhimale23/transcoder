import expresss from "express"
import { fileURLToPath } from "url"
import path from "path"
import cors from "cors";


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename);


const app = expresss()
app.use(expresss.static("uploads"));
app.use(cors());
app.get("/video/:filename", (req,res) => {
  const { filename } = req.params;
  const filePath = path.resolve(__dirname, "vedio", filename);

  res.sendFile(filePath, (err) => {
    if (err) {
      console.error("Error serving file:", err);
      res.status(404).send("File not found");
    }
  });
});

const server = app.listen(3000)

