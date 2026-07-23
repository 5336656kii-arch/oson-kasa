const sqlite3 = require('sqlite3');
const db = new sqlite3.Database('./backend/database.sqlite');
db.run("DELETE FROM users WHERE email = 'fozilchik0011@gmail.com'", function(err) {
  if (err) console.error(err);
  else console.log('Deleted. Rows affected: ' + this.changes);
});
