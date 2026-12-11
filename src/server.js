require('dotenv').config();
const createApp = require('./app');
const db = require('./db');

const port = process.env.PORT || 3000;

createApp(db).listen(port, () => {
  console.log(`DueTmr running at http://localhost:${port}`);
});