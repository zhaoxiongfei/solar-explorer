import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Quaternion,Euler} from 'three'
import {POLARIS,northUp} from '../src/view-orientation.js'

test('north-up aligns the projected Polaris direction without changing the view direction',()=>{
  for(const angles of [[.7,1.2,2.4],[-1,.3,-2],[0,0,0]]){
    const before=new Quaternion().setFromEuler(new Euler(...angles)),after=northUp(before)
    const view=new Vector3(0,0,1).applyQuaternion(before)
    assert(view.distanceTo(new Vector3(0,0,1).applyQuaternion(after))<1e-12)
    const projected=POLARIS.clone().projectOnPlane(view).normalize()
    assert(projected.distanceTo(new Vector3(0,1,0).applyQuaternion(after))<1e-12)
    assert(northUp(after).angleTo(after)<1e-7)
  }
})
test('a view directly along Polaris remains finite and stable',()=>{
  const q=new Quaternion().setFromUnitVectors(new Vector3(0,0,1),POLARIS)
  assert(northUp(q).angleTo(q)<1e-7)
})
