let RISClient;
async function RISInit(){
 RISClient=supabase.createClient(window.SUPABASE_CONFIG.url,window.SUPABASE_CONFIG.anonKey);
 const {data:{session}}=await RISClient.auth.getSession();
 if(session) RISOpen(session);
}
async function RISLogin(){
 let email=loginEmail.value,password=loginPassword.value;
 let {data,error}=await RISClient.auth.signInWithPassword({email,password});
 if(error){loginMsg.innerText=error.message;return;}
 RISOpen(data.session);
}
function RISOpen(session){
 onlineLogin.style.display='none';
 mainMenu.style.display='';
 onlineBar.style.display='';
 onlineUser.innerText=session.user.email;
 RISRefreshOnline();
}
async function RISRefreshOnline(){
 try{
  let {error}=await RISClient.from('shift_records').select('id').limit(1);
  if(error) throw error;
  onlineStatus.innerHTML='🟢 ONLINE';
  onlineStatus.className='online-ok';
 }catch(e){
  onlineStatus.innerHTML='🔴 OFFLINE';
  onlineStatus.className='online-bad';
 }
}
async function RISLogout(){await RISClient.auth.signOut();location.reload();}
RISInit();
