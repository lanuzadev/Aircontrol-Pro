const fs=require('node:fs');
const project=process.env.FIREBASE_PROJECT_ID||JSON.parse(fs.readFileSync('.firebaserc','utf8')).projects?.default;
const databaseURL=process.env.FIREBASE_DATABASE_URL;
if(!project||/^(your-|YOUR_|demo-)/.test(project))throw Error('Configura firebase use --add o FIREBASE_PROJECT_ID.');
module.exports={project,databaseURL};
