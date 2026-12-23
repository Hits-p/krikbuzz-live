// Import a consistent offline snapshot into an empty target.
// Copy the application records only, excluding sessions and push credentials.
const {DatabaseSync}=require('node:sqlite')
const openDatabase=require('./database')
const tables=['users','balls','picks','chat','recaps']
function migrate(source,target){
 const rows=target.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()
 if(rows.length)throw Error('Destination is not empty. No changes made.')
 const counts={}
 for(const table of tables){
 const schema=source.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(table)
 if(!schema)throw Error('Missing source table '+table)
 target.exec(schema.sql)
 const columns=source.prepare('PRAGMA table_info('+table+')').all().map(c=>c.name)
 const page=source.prepare('SELECT rowid AS cursor,* FROM '+table+' WHERE rowid>? ORDER BY rowid LIMIT 100')
 let cursor=0,total=0
 while(true){
 const batch=page.all(cursor)
 if(!batch.length)break
 const group='('+columns.map(()=>'?').join(',')+')'
 const values=batch.flatMap(row=>columns.map(name=>row[name] instanceof Uint8Array?Buffer.from(row[name]):row[name]))
 target.prepare('INSERT INTO '+table+' VALUES '+batch.map(()=>group).join(',')).run(...values)
 total+=batch.length
 cursor=batch.at(-1).cursor
 }
 const result=target.prepare('SELECT count(*) n FROM '+table).get().n
 if(result!==total)throw Error('Count mismatch for '+table)
 counts[table]=total
 }
 return counts
}
if(require.main===module){
 if(!process.env.TURSO_AUTH_TOKEN||!process.env.TURSO_DATABASE_URL||!process.argv[2])throw Error('Supply Turso credentials and a backup path')
 const source=new DatabaseSync(process.argv[2],{readOnly:true})
 try{
 const target=openDatabase()
 try{console.log(migrate(source,target))}finally{target.close()}
 }finally{source.close()}
}
module.exports=migrate
