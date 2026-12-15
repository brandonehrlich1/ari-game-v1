import {hasDevice} from './device.js';
import {syncNow} from './sync.js?v=17';

// Verify pairing against the server before starting a sensor session.
export async function approved(){
  if(!hasDevice())return false;
  try{
    const result=await syncNow();
    return hasDevice() && ['synced','pending','conflict'].includes(result.status);
  }catch{return false;}
}
