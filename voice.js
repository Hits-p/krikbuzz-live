function setupVoice(){
 const mic=$('mic'),cancel=$('cancelVoice'),status=$('voiceStatus')
 const field=$('ask').querySelector('input'),submit=$('ask').querySelector('.dark')
 const listen=$('listen'),synth=window.speechSynthesis
 const format=window.MediaRecorder&&['audio/webm','audio/mp4','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t))
 let current=null,speech=null,answer=''
 function stopSpeech(){
 if(speech){speech=null;synth.cancel()}
 listen.textContent='▶ Read aloud'
 }
 function setAnswer(text){
 stopSpeech()
 answer=text
 listen.hidden=!text||!synth||!window.SpeechSynthesisUtterance
 }
 listen.onclick=()=>{
 if(speech)return stopSpeech()
 const spoken=answer.replace(/(\d+)\/(\d+)/g,'$1 for $2').replace(/(\d+)\.(\d) overs/g,'$1 overs and $2 balls')
 const line=new SpeechSynthesisUtterance(spoken)
 speech=line
 line.lang='en-IN'
 line.onend=()=>{if(speech===line)stopSpeech()}
 line.onerror=()=>{if(speech===line){stopSpeech();status.textContent='This browser could not read the answer aloud.'}}
 listen.textContent='■ Stop reading'
 synth.speak(line)
 }
 function release(job){
 clearInterval(job.clock)
 clearTimeout(job.limit)
 job.stream?.getTracks().forEach(t=>t.stop())
 }
 function finish(job,message){
 release(job)
 if(job!==current)return
 current=null
 mic.disabled=field.disabled=submit.disabled=false
 cancel.hidden=true
 mic.classList.remove('recording')
 mic.setAttribute('aria-label','Record question')
 mic.title='Record question'
 status.textContent=message
 }
 function discard(){
 stopSpeech()
 const job=current
 if(!job)return
 job.controller.abort()
 finish(job,'Recording cancelled.')
 }
 cancel.onclick=discard
 window.addEventListener('pagehide',discard)
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&current?.recorder?.state==='recording')discard()})
 async function upload(job){
 release(job)
 if(job!==current)return
 mic.disabled=cancel.hidden=true
 status.textContent='Transcribing with Groq…'
 try{
 const response=await fetch(base+'transcribe',{method:'POST',signal:job.controller.signal,
 headers:{Authorization:'Bearer '+job.token},body:new Blob(job.chunks,{type:format})})
 const result=await response.json()
 if(job!==current)return
 if(response.status===401){setUser(null);dialog.showModal();return}
 if(!response.ok)throw Error(result.error)
 field.value=result.text
 finish(job,'Review your question, then tap Ask.')
 field.focus()
 }catch(e){finish(job,e.message||'Could not transcribe. Try typing.')}
 }
 function stop(job){
 if(job!==current||job.recorder?.state!=='recording')return
 clearInterval(job.clock)
 mic.disabled=cancel.hidden=true
 job.recorder.stop()
 release(job)
 }
 mic.onclick=async()=>{
 if(current)return stop(current)
 if(!session)return dialog.showModal()
 if(!format||!navigator.mediaDevices?.getUserMedia){
 status.textContent='Voice needs a microphone and a supported browser on HTTPS or localhost. You can still type.'
 return
 }
 setAnswer('')
 const job={token:session.token,controller:new AbortController(),chunks:[]}
 current=job
 field.disabled=submit.disabled=mic.disabled=true
 cancel.hidden=false
 status.textContent='Allow microphone access to start.'
 try{
 job.stream=await navigator.mediaDevices.getUserMedia({audio:true})
 if(job!==current||document.hidden){finish(job,'Recording cancelled.');return}
 const rec=job.recorder=new MediaRecorder(job.stream,{mimeType:format,audioBitsPerSecond:64000})
 rec.ondataavailable=e=>{if(e.data.size)job.chunks.push(e.data)}
 rec.onerror=()=>finish(job,'Recording failed. Try typing instead.')
 rec.onstop=()=>upload(job)
 rec.start()
 mic.disabled=false
 mic.classList.add('recording')
 mic.setAttribute('aria-label','Stop and transcribe')
 mic.title='Stop and transcribe'
 let seconds=15
 const tick=()=>{status.textContent='Listening · '+seconds+'s left. Tap stop to transcribe.'}
 tick()
 job.clock=setInterval(()=>{seconds--;tick()},1000)
 job.limit=setTimeout(()=>stop(job),15000)
 }catch(e){
 finish(job,e.name==='NotAllowedError'?'Microphone blocked. Allow it in site settings or type.':'Microphone unavailable. Check your device or type.')
 }
 }
 return {setAnswer,discard}
}
