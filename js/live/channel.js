// Thin wrapper around a Supabase Realtime channel (broadcast for edits, presence for "who is here").
// The channel name contains an unguessable room id, so only people with the link can join.
export function openChannel(sb,room,self,h){
  const ch=sb.channel('aveniq-live-'+room,{config:{broadcast:{self:false,ack:false},presence:{key:self.key}}});
  ch.on('broadcast',{event:'m'},({payload})=>{
    if(payload&&typeof payload==='object'&&payload.f&&payload.f!==self.key)h.onMessage(payload);
  });
  ch.on('presence',{event:'sync'},()=>{try{h.onPresence(ch.presenceState())}catch{}});
  ch.subscribe(status=>{
    if(status==='SUBSCRIBED'){try{ch.track({id:self.key,name:self.name,color:self.color,host:!!self.host,lm:self.lm||''})}catch{}}
    h.onStatus(status);
  });
  return {
    send(kind,data){
      try{ch.send({type:'broadcast',event:'m',payload:Object.assign({f:self.key,n:self.name,c:self.color,k:kind},data||{})})}catch{}
    },
    close(){try{sb.removeChannel(ch)}catch{try{ch.unsubscribe()}catch{}}}
  };
}
