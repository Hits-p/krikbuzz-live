const assert=require('node:assert/strict')
const test=require('node:test')
const vm=require('node:vm')
const code=require('node:fs').readFileSync('voice.js','utf8')
test('Voice consent, cancel, blocked mic, automatic stop and read aloud',async()=>{
 const fields={}
 const $=id=>fields[id]??={classList:{add(){},remove(){}},setAttribute(){},querySelector:$,focus(){}}
 let denied=true,stops=0,uploads=0,timeout,spoken
 class Recorder{
 static isTypeSupported(){return true}
 start(){this.state='recording'}
 stop(){this.state='inactive';this.ondataavailable({data:new Blob(['test'])});this.onstop()}
 }
 const stream={getTracks:()=>[{stop(){stops++}}]}
 const context={$,session:{token:'test'},base:'/',Blob,AbortController,MediaRecorder:Recorder,
 navigator:{mediaDevices:{async getUserMedia(){if(denied)throw {name:'NotAllowedError'};return stream}}},
 setTimeout(fn,ms){assert.equal(ms,15000);timeout=fn},clearTimeout(){},setInterval(){},clearInterval(){},
 document:{addEventListener(){}},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
 window:{addEventListener(){},MediaRecorder:Recorder,SpeechSynthesisUtterance:true,speechSynthesis:{speak(line){spoken=line.text},cancel(){}}},
 fetch:async()=>{uploads++;return {ok:true,json:async()=>({text:'How many fours?'})}}}
 const voice=vm.runInNewContext(code+';setupVoice()',context)
 await $('mic').onclick()
 assert.match($('voiceStatus').textContent,/blocked/)
 denied=false
 await $('mic').onclick()
 $('cancelVoice').onclick()
 assert.equal(uploads,0)
 assert.ok(stops)
 await $('mic').onclick()
 timeout()
 await new Promise(r=>setImmediate(r))
 assert.equal(uploads,1)
 assert.equal($('input').value,'How many fours?')
 voice.setAnswer('IND 12/1 after 2.3 overs.')
 $('listen').onclick()
 assert.equal(spoken,'IND 12 for 1 after 2 overs and 3 balls.')
})
