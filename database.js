const {DatabaseSync}=require('node:sqlite')
function openDatabase(env=process.env){
 const {TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:token}=env
 if(!url&&!token&&env.DB_DRIVER!=='libsql')return new DatabaseSync(env.DB_PATH||'match.db')
 if((url||token)&&(!/^libsql:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.turso\.io$/i.test(url)||!token))throw Error('Invalid Turso configuration')
 const Driver=require('libsql')
 const db=new Driver(url?(env.TURSO_REPLICA_PATH||'replica.db'):env.DB_PATH,
 url?{syncUrl:url,authToken:token,readYourWrites:true}:{})
 if(url)db.sync()
 return db
}
module.exports=openDatabase
