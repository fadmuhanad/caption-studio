import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2';
import { FFmpeg } from 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm/index.js';
import { toBlobURL } from 'https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.2/dist/esm/index.js';
const $=id=>document.getElementById(id);
const video=$('video'),frame=$('frame'),caption=$('caption');
let file=null,videoUrl=null,asr=null,ffmpeg=null,duration=0,segments=[],active=-1;
const fmt=n=>String(Math.floor((n||0)/60)).padStart(2,'0')+':'+String(Math.floor((n||0)%60)).padStart(2,'0');
function draw(){
 const ws=$('transcript').value.trim().split(/\s+/).filter(Boolean);
 $('wordCount').textContent=ws.length+' كلمة';$('wordchips').replaceChildren();
 ws.forEach((w,i)=>{const b=document.createElement('button');b.textContent=w;b.className=i===active?'active':'';b.onclick=()=>{active=i;draw()};$('wordchips').append(b)});
 caption.replaceChildren();ws.forEach((w,i)=>{const s=document.createElement('span');s.textContent=w+' ';if($('highlight').checked&&i===active)s.className='hot';caption.append(s)});
 caption.style.fontFamily=$('font').value;caption.style.fontSize=$('size').value+'px';caption.style.color=$('color').value;
 caption.style.textShadow=$('shadow').checked?'0 3px 8px #000':'none';caption.style.webkitTextStroke=$('outline').checked?'1px #111':'0 transparent';
 caption.style.setProperty('--hot',$('highlightColor').value);caption.className='caption '+$('position').value;
 $('export').disabled=!file||!$('transcript').value.trim();
}
$('videoFile').onchange=e=>{
 const f=e.target.files&&e.target.files[0];if(!f)return;
 if(!f.type.startsWith('video/'))return alert('اختر ملف فيديو صالحًا');
 if(videoUrl)URL.revokeObjectURL(videoUrl);file=f;videoUrl=URL.createObjectURL(f);video.src=videoUrl;video.hidden=false;$('placeholder').hidden=true;
 $('fileLabel').textContent=f.name;$('videoMeta').textContent=(f.size/1048576).toFixed(1)+' MB · ملف محلي';$('transcribe').disabled=false;
 video.onloadedmetadata=()=>{duration=video.duration;$('duration').textContent=fmt(duration);$('time').textContent='00:00 / '+fmt(duration)};
};
function play(){if(video.paused)video.play();else video.pause()}
$('play').onclick=play;$('play2').onclick=play;
video.onplay=()=>{$('play').textContent='Ⅱ إيقاف';$('play2').textContent='Ⅱ'};
video.onpause=()=>{$('play').textContent='▶ تشغيل';$('play2').textContent='▶'};
video.ontimeupdate=()=>{
 const t=video.currentTime;$('seek').value=duration?t/duration*100:0;$('time').textContent=fmt(t)+' / '+fmt(duration);
 $('timelineProgress').style.width=(duration?t/duration*100:0)+'%';
 const i=segments.findIndex(s=>t>=s.start&&t<s.end);if(i>=0&&i!==active){active=i;draw()}
};
$('seek').oninput=e=>{if(duration)video.currentTime=Number(e.target.value)/100*duration};
$('transcript').oninput=draw;
['font','size','color','highlightColor','position','highlight','shadow','outline'].forEach(id=>$(id).addEventListener('input',()=>{$('sizeLabel').textContent=$('size').value+'px';draw()}));
$('aspect').onchange=()=>{frame.className='frame '+({'16:9':'wide','1:1':'square','9:16':''}[$('aspect').value])};
$('designTab').onclick=()=>{$('designPanel').hidden=false;$('textPanel').hidden=true;$('designTab').classList.add('on');$('textTab').classList.remove('on')};
$('textTab').onclick=()=>{$('designPanel').hidden=true;$('textPanel').hidden=false;$('textTab').classList.add('on');$('designTab').classList.remove('on')};
$('fontFile').onchange=async e=>{
 const f=e.target.files&&e.target.files[0];if(!f)return;const bytes=await f.arrayBuffer();const objectUrl=URL.createObjectURL(f);
 const face=new FontFace('UploadedFont','url('+objectUrl+')');await face.load();document.fonts.add(face);
 const option=new Option(f.name,'UploadedFont');$('font').add(option);$('font').value='UploadedFont';draw();
};
$('transcribe').onclick=async()=>{
 try{
  $('transcribe').disabled=true;$('modelStatus').textContent='تحميل نموذج Whisper...';$('progress').style.width='4%';
  env.allowLocalModels=false;env.useBrowserCache=true;
  if(!asr)asr=await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{dtype:'q8',device:'wasm',progress_callback:p=>{if(p.status==='progress'&&p.progress)$('modelStatus').textContent='تحميل النموذج '+Math.round(p.progress)+'%'}});
  $('modelStatus').textContent='استخراج المسار الصوتي...';
  const audioFF=await loadFFmpeg();const inputExt=(file.name.match(/\\.[^.]+$/)||['.mp4'])[0];
  await audioFF.writeFile('audio-source'+inputExt,new Uint8Array(await file.arrayBuffer()));
  await audioFF.exec(['-i','audio-source'+inputExt,'-vn','-ac','1','-ar','16000','-f','wav','speech.wav']);
  const wav=await audioFF.readFile('speech.wav');const ctx=new AudioContext();
  const wavBuffer=wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength);
  const decoded=await ctx.decodeAudioData(wavBuffer);
  const audio=decoded.getChannelData(0);
  $('modelStatus').textContent='التعرف على الكلام العربي...';$('progress').style.width='45%';
  const result=await asr(audio,{language:'ara',task:'transcribe',return_timestamps:'word',chunk_length_s:20,stride_length_s:4});
  segments=(result.chunks||[]).map(c=>({text:c.text.trim(),start:c.timestamp&&c.timestamp[0]||0,end:c.timestamp&&c.timestamp[1]||0})).filter(s=>s.text);
  $('transcript').value=segments.length?segments.map(s=>s.text).join(' '):result.text||'';active=0;draw();
  $('progress').style.width='100%';$('modelStatus').textContent='اكتمل التفريغ. راجع النص والتوقيت قبل النشر.';
  $('timelineInfo').textContent=segments.length+' توقيتات';await ctx.close();
 }catch(err){console.error(err);$('modelStatus').textContent='تعذر التفريغ: '+(err.message||err);alert('تعذر استخراج الكلام. جرب ملفًا أقصر أو متصفحًا أحدث.')}
 finally{$('transcribe').disabled=false}
};
async function loadFFmpeg(){
 if(ffmpeg&&ffmpeg.loaded)return ffmpeg;
 ffmpeg=new FFmpeg();ffmpeg.on('progress',p=>{$('progress').style.width=Math.round(p.progress*100)+'%';$('exportStatus').textContent='تصدير الفيديو '+Math.round(p.progress*100)+'%'});
 const base='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd';
 await ffmpeg.load({coreURL:await toBlobURL(base+'/ffmpeg-core.js','text/javascript'),wasmURL:await toBlobURL(base+'/ffmpeg-core.wasm','application/wasm')});
 return ffmpeg;
}
function stamp(t){return Math.floor(t/3600)+':'+String(Math.floor(t%3600/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')+'.'+String(Math.floor(t%1*100)).padStart(2,'0')}
function escapeAss(s){return s.replace(/\\/g,'\\\\').replace(/{/g,'\\{').replace(/}/g,'\\}').replace(/\n/g,'\\N')}
$('export').onclick=async()=>{
 try{
  $('export').disabled=true;$('exportStatus').textContent='تهيئة FFmpeg...';const ff=await loadFFmpeg();
  const ext=file.name.match(/\.[^.]+$/)&&file.name.match(/\.[^.]+$/)[0]||'.mp4';const input='source'+ext;
  await ff.writeFile(input,new Uint8Array(await file.arrayBuffer()));let events='';
  if(segments.length){segments.forEach(s=>{events+='Dialogue: 0,'+stamp(s.start)+','+stamp(Math.max(s.end,s.start+.12))+',Default,,0,0,0,,{\\an'+({'bottom':2,'middle':5,'top':8}[$('position').value])+'}'+escapeAss(s.text)+'\n'})}
  else events='Dialogue: 0,0:00:00.00,'+stamp(duration)+',Default,,0,0,0,,{\\an2}'+escapeAss($('transcript').value)+'\n';
  const alignment={'bottom':2,'middle':5,'top':8}[$('position').value];
  const ass='[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: Default,'+$('font').value+','+Math.round(Number($('size').value)*1.5)+',&H00FFFFFF,&H000000FF,&H80000000,&H80000000,-1,0,0,0,100,100,0,0,1,'+($('outline').checked?'2':'1')+','+($('shadow').checked?'2':'0')+','+alignment+',40,40,70,1\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n'+events;
  await ff.writeFile('captions.ass',new TextEncoder().encode(ass));
  const aspect=$('aspect').value;
  const vf=aspect==='9:16'?'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2':aspect==='1:1'?'scale=1080:1080:force_original_aspect_ratio=decrease,pad=1080:1080:(ow-iw)/2:(oh-ih)/2':'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2';
  $('exportStatus').textContent='إنشاء ملف MP4...';
  await ff.exec(['-i',input,'-vf',vf+',subtitles=captions.ass','-c:v','libx264','-preset','ultrafast','-crf','23','-c:a','aac','-b:a','160k','-movflags','+faststart','result.mp4']);
  const out=await ff.readFile('result.mp4');const blob=new Blob([out.buffer],{type:'video/mp4'});const downloadUrl=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=downloadUrl;a.download='caption-studio.mp4';a.click();setTimeout(()=>URL.revokeObjectURL(downloadUrl),60000);
  $('exportStatus').textContent='اكتمل التصدير وتم تنزيل MP4.';
 }catch(err){console.error(err);$('exportStatus').textContent='فشل التصدير: '+(err.message||err);alert('تعذر التصدير. قد تكون ذاكرة المتصفح غير كافية.')}
 finally{$('export').disabled=false}
};
draw();