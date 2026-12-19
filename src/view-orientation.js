import {Vector3,Matrix4,Quaternion} from 'three'

// SIMBAD ICRS/J2000 position of Polaris (proper motion omitted).
// https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=Polaris
const ra=(2+31/60+49.09456/3600)*Math.PI/12
const dec=(89+15/60+50.7923/3600)*Math.PI/180
export const POLARIS=new Vector3(Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec))

// Rotate only around the viewing axis: preserve target, position and zoom.
export function northUp(quaternion){
  const view=new Vector3(0,0,1).applyQuaternion(quaternion)
  const up=POLARIS.clone().addScaledVector(view,-POLARIS.dot(view))
  // Looking directly along Polaris has no defined screen-north direction.
  if(up.lengthSq()<1e-12)return quaternion.clone()
  up.normalize()
  const right=up.clone().cross(view).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right,up,view))
}
