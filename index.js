const express = require("express");
const env = process.env;
const PORT = env.port || 3000;

const app = express();

app.use(express.json());

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
})