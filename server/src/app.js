import cors from 'cors';
import express from 'express';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import analyzeRoutes from './routes/analyzeRoutes.js';
import {config} from './config.js';

const dist=fileURLToPath(new URL('../../client/dist',import.meta.url));
function limitAnalyses(max=20,windowMs=60000) {
  let started=Date.now(), count=0, active=0;
  return (req,res,next)=>{
    if(req.method!=='POST' || !/^\/(?:analyze|demo)\/?$/.test(req.path)) return next();
    if(Date.now()-started>windowMs){started=Date.now();count=0;}
    if(count>=max || active>=3) return res.status(429).json({message:'Review service is busy. Try again in a minute.'});
    count++;active++;
    let released=false;
    const release=()=>{if(!released){released=true;active--;}};
    res.once('finish',release).once('close',release);
    next();
  };
}
export function createApp(){
  const app=express();
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});
    next();
  });
  app.use(cors({origin:[config.clientUrl,'http://localhost:5173'],methods:['GET','POST','OPTIONS'],allowedHeaders:['Content-Type']}));
  app.use(express.json({limit:'16kb'}));
  app.get('/api/health',(_req,res)=>res.json({status:'ok',service:'pr-review-simulator',project:'ReviewOpt',
    aiEnabled:Boolean(config.allowAi && config.openAiApiKey),
    prAiEnabled:Boolean(config.allowAi && (config.openAiApiKey || config.llamaPort)), reviewBudget:config.reviewBudget}));
  app.use('/api',limitAnalyses(),analyzeRoutes);
  app.use('/api',(_req,res)=>res.status(404).json({message:'API route not found.'}));
  if(existsSync(dist)) {
    app.use(express.static(dist,{index:false}));
    app.get('/',(_req,res)=>res.sendFile('index.html',{root:dist}));
  }
  app.use((_req,res)=>res.status(404).json({message:'Route not found. Build the frontend with npm run build.'}));
  app.use((error,_req,res,_next)=>{
    const status=error.statusCode||error.status||500;
    res.status(status).json({message:status>=500?'Review service failed. Try again later.':error.message||'Request failed.'});
  });
  return app;
}
