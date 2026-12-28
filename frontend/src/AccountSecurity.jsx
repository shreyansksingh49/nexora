import {useEffect,useState} from "react";
import "./AccountSecurity.css";

const titles={
  enrol:"Send verification code",verify:"Verify recovery email",remove:"Remove recovery email",
  password:"Change password",forgot:"Send reset code",reset:"Reset password"
};

export default function AccountSecurity({session,api,locked,setLocked,finish}){
  const token=session?.token;
  const [open,setOpen]=useState(false);
  const [action,setAction]=useState("");
  const [note,setNote]=useState("");
  const [status,setStatus]=useState(null);
  const [identity,setIdentity]=useState({});
  const [version,refresh]=useState(0);
  const next=action==="reset" || action==="password";
  const code=action==="reset" || action==="verify";

  useEffect(()=>{
    if(!open||!token)return;
    let mounted=true;
    api("/account","GET",undefined,token).then(data=>{
      if(mounted)setStatus(data);
    }).catch(e=>{if(mounted)setNote(e.message);});
    return ()=>{mounted=false;};
  },[open,token,version,api]);

  function select(value){
    setAction(value);
    setNote("");
  }
  async function submit(event){
    event.preventDefault();
    if(locked)return;
    const form=event.currentTarget;
    const data=Object.fromEntries(new FormData(form));
    if(next && data.repeat!==data.newPassword){setNote("New passwords must match.");return;}
    delete data.repeat;
    setLocked(true);
    setNote("Please wait…");
    try{
      const result=await api("/account/"+action,"POST",data,token);
      if(action==="forgot"){
        setIdentity(data);
        setAction("reset");
        setNote(result.message);
      }else if(!result.success){
        setNote("Unable to confirm the change. Please retry.");
      }else if(action==="enrol"){
        setAction("verify");
        setNote("Check your inbox. Paste the code and re-enter your current password within 10 minutes.");
      }else if(next){
        finish("Password updated. All sessions ended. Sign in with your new password.");
        setIdentity({});
        select("");
        setOpen(false);
      }else{
        setAction("");
        setStatus(null);
        refresh(v=>v+1);
        setNote(action==="remove"?"Recovery email removed.":"Recovery email verified.");
      }
    }catch(e){
      if(e.status===401)finish("Sign in again to continue.");
      else setNote(e.message);
    }finally{
      form.reset();
      setLocked(false);
    }
  }
  return <section className="nv-account na-security">
    <button type="button" aria-expanded={open} disabled={locked} onClick={()=>{
      setOpen(!open);select(token?"":"forgot");setIdentity({});setStatus(null);
    }}>{token?"Account security":"Forgot password?"}<span aria-hidden="true">{open?"−":"+"}</span></button>
    {open && <>
      {token && !action && <>
        <p>Recovery email · {status ? status.email || "Not set" : "Checking…"}</p>
        <p>Only an address verified here can reset your password. Family alert settings are separate.</p>
        {status && !status.configured && <p>Email delivery is unavailable.</p>}
        <button disabled={locked||!status?.configured} onClick={()=>select("enrol")}>{status?.email?"Replace recovery email":"Add recovery email"}</button>
        <button disabled={locked} onClick={()=>select("verify")}>I have a verification code</button>
        {status?.email && <button disabled={locked} onClick={()=>select("remove")}>Remove recovery email</button>}
        <button disabled={locked} onClick={()=>select("password")}>Change password</button>
      </>}
      {action && <form key={action} onSubmit={submit}>
        {!token && <>
          <p>Use the recovery address you verified in Account security. A family alert address alone cannot reset a password.</p>
          <label>Username<input required name="username" defaultValue={identity.username} autoComplete="username" minLength={3} maxLength={24}/></label>
        </>}
        {(!token||action==="enrol") && <label>Recovery email<input required type="email" name="email" autoComplete="email" maxLength={254} defaultValue={identity.email}/></label>}
        {action==="remove" && <p>You will lose email recovery until you verify an address again. Pending codes will be cancelled.</p>}
        {code && <label>Email code<input required name="code" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} placeholder="Paste your 32-character code"/></label>}
        {token && <label>Current password<input required name="password" type="password" autoComplete="current-password" minLength={12} maxLength={128}/></label>}
        {next && <>
          <label>New password<input required name="newPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" placeholder="12–128 characters"/></label>
          <label>Confirm new password<input required name="repeat" type="password" minLength={12} maxLength={128} autoComplete="new-password"/></label>
          <p>Updating your password signs you out on every device.</p>
        </>}
        <button type="submit" disabled={locked}>{titles[action]}</button>
        {!token && <button type="button" disabled={locked} onClick={()=>select(code?"forgot":"reset")}>{code?"Request another code":"I have a reset code"}</button>}
        <button type="button" disabled={locked} onClick={()=>{select("");if(!token)setOpen(false);}}>Cancel</button>
      </form>}
      <p role="status">{note}</p>
    </>}
  </section>;
}
