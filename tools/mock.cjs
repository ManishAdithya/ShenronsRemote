// Emulator only. Reach this loopback server at 10.0.2.2 from the Android emulator.
const http = require('node:http')
const pin = String(require('node:crypto').randomInt(1000,10000))
console.log("Simulated TV code", pin)
let volume = 18, mute = false, power = "active", paired
const keys = 'Up Down Left Right Confirm Home Return VolumeUp VolumeDown Mute Play Pause Prev Next Input PowerOff InternetVideo ChannelUp ChannelDown EPG Num0 Num1 Num2 Num3 Num4 Num5 Num6 Num7 Num8 Num9'.split(' ')
const buttons = keys.map((name,i)=>({name,value:Buffer.from([1,i]).toString('base64')}))
http.createServer((req,res)=>{
  let data = ''
  req.on('data', d=>data+=d)
  req.on('end',()=>{
    const send = (body,status=200)=>{res.writeHead(status); res.end(JSON.stringify(body))}
    const ok = (...result)=>send({result})
    const auth = req.headers.cookie === 'auth=mock'
    if(req.url==='/sony/IRCC'){
      if(!auth) return send({},403)
      const key = buttons.find(k=>data.includes('>'+k.value+'<'))?.name
      console.log("IRCC",key)
      if(key==='VolumeUp') volume++
      if(key==='VolumeDown') volume--
      if(key==='Mute') mute=!mute
      if(key==='PowerOff') power='standby'
      return ok()
    }
    const {method,params} = JSON.parse(data)
    console.log(method,auth)
    if(method==='getRemoteControllerInfo') return ok({},buttons)
    if(method==='actRegister'){
      if(paired!==params[0].clientid && req.headers.authorization!=='Basic '+Buffer.from(':'+pin).toString('base64')) return send({},401)
      paired=params[0].clientid
      res.setHeader('Set-Cookie','auth=mock; Path=/; HttpOnly')
      return ok()
    }
    if(method==='getPowerStatus') return ok({status:power})
    if(!auth) return send({},403)
    if(method==='getSystemInformation') return ok({model:'KDL-50W900B'})
    if(method==='getVolumeInformation') return ok([{volume,mute,maxVolume:100,target:'speaker'}])
    if(process.argv.includes('--apps')){
      if(method==='getMethodTypes') return ok(['setActiveApp',[],[],'1.0'],['setTextForm',['string'],['int'],'1.0'])
      if(method==='setTextForm' && typeof params[0]==='string') return ok(0)
      if(method==='getApplicationList') return ok([{title:'YouTube',uri:'mock:youtube'}])
      if(method==='setActiveApp' && params[0].uri==='mock:youtube') return ok()
    }
    send({error:[12,'unsupported']})
  })
}).listen(80,'127.0.0.1')
