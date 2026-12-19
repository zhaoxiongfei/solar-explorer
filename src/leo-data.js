// Compact OMM fields. The same parser is used for the bundled snapshot and live updates.
export const day=86400000
export const gpURL='https://api.satellitedata.dev/v1/gp-current/download/gp-current.csv'
export const catURL='https://raw.githubusercontent.com/astrion-tech/celestrak-mirror/main/satcat/satcat.csv'

function fields(line){
  if(!line.includes('"'))return line.split(',')
  const result=[]
  let field='',quoted=false
  for(let i=0;i<line.length;i++){
    const ch=line[i]
    if(ch==='"'){
      if(quoted&&line[i+1]==='"'){field+='"';i++}
      else quoted=!quoted
    }else if(ch===','&&!quoted){result.push(field);field=''}
    else field+=ch
  }
  result.push(field)
  return result
}

function read(csv,columns,callback){
  const [first,...lines]=csv.trim().split(/\r?\n/)
  const names=first.trim().toLowerCase().split(',')
  const indexes=columns.split(' ').map(name=>names.indexOf(name))
  if(indexes.includes(-1))throw Error('目录字段不匹配')
  for(const line of lines){
    const values=fields(line)
    if(values.length===names.length)callback(indexes.map(i=>values[i]))
  }
}

export function catalog(csv){
  const map=new Map()
  read(csv,'norad_cat_id object_type ops_status_code owner launch_date decay_date',([id,...data])=>{
    map.set(+id,data)
  })
  if(map.size<10000)throw Error('卫星状态目录不完整')
  return map
}

export function compact(csv,meta,published){
  const rows=[]
  const keys='norad_cat_id object_name object_id epoch mean_motion eccentricity inclination ra_of_asc_node arg_of_pericenter mean_anomaly bstar mean_motion_dot mean_motion_ddot perigee_km apogee_km'
  read(csv,keys,([num,name,intl,stamp,...params])=>{
    const id=+num,epoch=Date.parse(stamp)
    const [kind='',status='',owner='',launch='',decay]=meta.get(id)||[]
    const values=params.map(Number)
    const [motion,ecc,inc,ra,arg,anomaly,drag,dot,ddot,per,apo]=values
    if(decay||!Number.isSafeInteger(id)||!epoch||!values.every(Number.isFinite)||
      apo>2000||per<0||apo<per||motion<=0||ecc<0||ecc>=1||inc<0||inc>180)return
    rows.push([id,name,intl,stamp,motion,ecc,inc,ra,arg,anomaly,drag,dot,ddot,
      Math.round(per),Math.round(apo),kind,status,owner,launch])
  })
  if(rows.length<10000||!rows.some(r=>r[0]===25544)||!Number.isFinite(published))throw Error('轨道目录不完整')
  return {published,rows}
}

export function elements([id,,,epoch,motion,ecc,inc,ra,arg,anomaly,drag,dot,ddot]){
  return {NORAD_CAT_ID:id,EPOCH:epoch,MEAN_MOTION:motion,ECCENTRICITY:ecc,INCLINATION:inc,
    RA_OF_ASC_NODE:ra,ARG_OF_PERICENTER:arg,MEAN_ANOMALY:anomaly,BSTAR:drag,MEAN_MOTION_DOT:dot,MEAN_MOTION_DDOT:ddot}
}

export function describe(row,i){
  const [id,name,intl,stamp,motion]=row
  const [per,apo,kind,status,owner,launch]=row.slice(13)
  const station=id===25544||id===48274
  const active=station||kind==='PAY'&&['+','P','B','S','X'].includes(status)
  const type=station?'station':kind==='DEB'?'debris':kind==='R/B'?'rocket':
    kind==='PAY'&&status==='-'?'inactive':!active?'unknown':
    name.startsWith('STARLINK')?'starlink':owner==='PRC'?'china':'active'
  return {i,id,name,intl,epoch:Date.parse(stamp),motion,per,apo,kind,status,owner,launch,type,active}
}
