// JPL DE440s, km and km/s in the J2000 equatorial frame. All dates are UTC.
import { RotationAxis, Rotation_EQD_EQJ, RotateVector, Vector, MakeTime, SiderealTime } from 'astronomy-engine'
import { Vector3, Matrix4, Quaternion } from 'three'

export const AU = 149597870.7
export const DAY = 86400000
export const MIN = Date.UTC(1990,0)
export const MAX = Date.UTC(2061,0)-1
const epoch = Date.UTC(2000,0,1,12)
const radians = Math.PI/180
const leaps = ['1991-01','1992-07','1993-07','1994-07','1996-01','1997-07','1999-01',
  '2006-01','2009-01','2012-07','2015-07','2017-01'].map(s=>Date.parse(s+'-01T00:00Z'))

export function tdb(ms) {
  const tt = (ms-epoch)/1000 + 32.184 + 25 + leaps.filter(t=>ms>=t).length
  const g = (357.53+0.9856003*tt/86400)*radians
  return tt + 0.001658*Math.sin(g) + 0.000014*Math.sin(2*g)
}

export class Ephemeris {
  constructor(buffer) {
    const data = new Float64Array(buffer)
    this.segments = {}
    for (let i=0; i<data.length;) {
      const id=data[i++], stride=data[i++], count=data[i++]
      if (!(stride>2 && count>0 && i+count*stride<=data.length)) throw Error('星历文件不完整')
      this.segments[id] = { data:data.subarray(i,i+stride*count), stride, count }
      i+=stride*count
    }
  }

  // Evaluate Chebyshev polynomials and their derivatives in one recurrence.
  segment(id,t) {
    const {data,stride,count} = this.segments[id]
    const index=Math.floor((t-data[0]+data[1])/(2*data[1]))
    if(index<0 || index>=count) throw RangeError('超出星历覆盖范围')
    const off=index*stride, half=data[off+1], x=(t-data[off])/half
    const n=(stride-2)/3
    const pos=new Vector3(), vel=new Vector3()
    for(let axis=0;axis<3;axis++) {
      const base=off+2+n*axis
      let a=1,b=x,da=0,db=1,p=data[base]+x*data[base+1],v=data[base+1]
      for(let i=2;i<n;i++) {
        const c=2*x*b-a, dc=2*(b+x*db)-da
        p+=data[base+i]*c
        v+=data[base+i]*dc
        a=b; b=c; da=db; db=dc
      }
      pos.setComponent(axis,p)
      vel.setComponent(axis,v/half)
    }
    return {pos,vel}
  }

  state(id,t,sun=this.segment(10,t)) {
    const state=this.segment(id,t)
    if(id===399 || id===301) {
      const emb=this.segment(3,t)
      state.pos.add(emb.pos)
      state.vel.add(emb.vel)
    }
    state.pos.sub(sun.pos)
    state.vel.sub(sun.vel)
    return state
  }

  // Orbit guides sample a sidereal period centred on the displayed time.
  track(body,ms,steps) {
    const points=[]
    for(let i=0;i<=steps;i++){
      const t=tdb(ms+(i/steps-0.5)*body.days*DAY)
      const pos=body.id===301 ? this.segment(301,t).pos.sub(this.segment(399,t).pos) : this.state(body.id,t).pos
      points.push(pos)
    }
    return points
  }
}

export function orientation(name,ms) {
  const time=MakeTime(new Date(ms))
  const {north,spin}=RotationAxis(name,time)
  const pole=new Vector3(north.x,north.y,north.z)
  let prime
  if(name==='Earth'){
    const angle=SiderealTime(time)*15*radians
    const p=RotateVector(Rotation_EQD_EQJ(time),new Vector(Math.cos(angle),Math.sin(angle),0,time))
    prime=new Vector3(p.x,p.y,p.z)
  } else {
    prime=new Vector3(-pole.y,pole.x,0).normalize().applyAxisAngle(pole,(spin%360)*radians)
  }
  // Three's equirectangular mesh has u=0.5 at +X, north +Y, east -Z.
  const rotation=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(prime,pole,prime.clone().cross(pole)))
  return {pole,rotation}
}
