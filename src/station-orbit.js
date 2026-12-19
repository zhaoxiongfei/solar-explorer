import {json2satrec,sgp4,jday,gstime,eciToGeodetic} from 'satellite.js'
import {Vector3,Quaternion,Matrix4} from 'three'

export const stationRecord=omm=>json2satrec(omm)
export function stationState(record,ms,earthRotation){
  const jd=jday(new Date(ms))
  if(Math.abs(jd-record.jdsatepoch)>14)return null
  const pv=sgp4(record,(jd-record.jdsatepoch)*1440)
  if(!pv?.position||!pv?.velocity||!Number.isFinite(pv.position.x+pv.position.y+pv.position.z))return null
  const gmst=gstime(new Date(ms))
  // Same TEME -> pseudo Earth-fixed -> IAU/J2000 mapping as the LEO layer.
  // UT1≈UTC; polar motion and high-precision TEME precession corrections omitted.
  const transform=earthRotation.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-Math.PI/2))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-gmst))
  const position=new Vector3(pv.position.x,pv.position.y,pv.position.z).applyQuaternion(transform)
  const velocity=new Vector3(pv.velocity.x,pv.velocity.y,pv.velocity.z).applyQuaternion(transform)
  const radial=position.clone().normalize()
  const along=velocity.clone().addScaledVector(radial,-velocity.dot(radial)).normalize()
  // Model core points towards +Y from its node; approximate forward is -Y.
  // Adopt a documented LVLH reference, NOT measured torque-equilibrium attitude.
  const y=along.clone().negate(),z=radial.clone().negate(),x=y.clone().cross(z).normalize()
  const attitude=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z))
  return {position,velocity,attitude,...eciToGeodetic(pv.position,gmst)}
}

export function sunlightFraction(position,sunFromEarth){
  const toSun=sunFromEarth.clone().sub(position),toEarth=position.clone().negate()
  const a=Math.asin(695700/toSun.length()),b=Math.asin(6378.137/toEarth.length())
  const d=toSun.angleTo(toEarth)
  if(d>=a+b)return 1
  if(d<=Math.abs(b-a))return b>=a?0:1-b*b/(a*a)
  const x=(d*d+a*a-b*b)/(2*d)
  const area=a*a*Math.acos(Math.max(-1,Math.min(1,x/a)))+b*b*Math.acos(Math.max(-1,Math.min(1,(d-x)/b)))-d*Math.sqrt(Math.max(0,a*a-x*x))
  return Math.max(0,Math.min(1,1-area/(Math.PI*a*a)))
}
