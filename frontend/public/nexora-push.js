self.addEventListener("push",event=>{
 event.waitUntil(self.registration.showNotification("NEXORA",{
  body:"A family alert is available. Open Community to review it.",tag:"nexora-family"
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const tab of tabs){
   const url=new URL(tab.url);
   if(url.origin===self.location.origin&&url.pathname==="/"&&url.hash==="#community")return tab.focus();
  }
  return self.clients.openWindow("/#community");
 })());
});
