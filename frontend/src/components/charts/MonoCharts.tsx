import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

export type SeriesPoint = { label: string; value: number };
const ink = "#142B24", green = "#17836C";

export function MonoLineChart({ data, height = 180 }: { data: SeriesPoint[]; height?: number }) {
  const width=620,pad=18,max=Math.max(...data.map(d=>d.value),1),usable=height-42;
  const points=data.map((d,i)=>({x:pad+(i*(width-pad*2))/Math.max(data.length-1,1),y:15+usable-(d.value/max)*usable}));
  const line=points.map((p,i)=>`${i?"L":"M"}${p.x},${p.y}`).join(" "), area=`${line} L${points.at(-1)?.x||pad},${height-27} L${pad},${height-27} Z`;
  return <View accessible accessibilityLabel={`Active users trend. Latest value ${data.at(-1)?.value||0}`}><Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}><Defs><LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={green} stopOpacity="0.28"/><Stop offset="1" stopColor={green} stopOpacity="0.01"/></LinearGradient></Defs><Path d={area} fill="url(#fade)"/><Path d={line} fill="none" stroke={green} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>{points.map((p,i)=><Circle key={i} cx={p.x} cy={p.y} r="4" fill="#fff" stroke={green} strokeWidth="3"/>)}</Svg><View style={s.axis}><Text style={s.axisText}>{data[0]?.label}</Text><Text style={s.axisText}>{data.at(-1)?.label}</Text></View></View>;
}
export function MonoBarChart({ data, height = 190 }: { data: SeriesPoint[]; height?: number }) {
  const width=620,max=Math.max(...data.map(d=>d.value),1),gap=14,bar=(width-32-gap*(data.length-1))/data.length;
  return <View accessible accessibilityLabel={`Feature usage chart with ${data.length} features`}><Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>{data.map((d,i)=>{const h=Math.max(8,(d.value/max)*(height-42));return <Rect key={d.label} x={16+i*(bar+gap)} y={height-24-h} width={bar} height={h} rx={Math.min(14,bar/2)} fill={i===0?green:ink} opacity={1-i*0.055}/>})}</Svg><View style={s.labels}>{data.map(d=><Text numberOfLines={1} key={d.label} style={s.barLabel}>{d.label.replace(/_/g," ")}</Text>)}</View></View>;
}
export function MonoDonut({ value, label }: { value: number; label: string }) { const pct=Math.min(100,Math.max(0,value)),circ=2*Math.PI*48; return <View style={s.donutWrap} accessible accessibilityLabel={`${label}: ${pct} percent`}><Svg width={132} height={132} viewBox="0 0 120 120"><Circle cx="60" cy="60" r="48" fill="none" stroke="#E5ECE9" strokeWidth="12"/><Circle cx="60" cy="60" r="48" fill="none" stroke={green} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${circ*pct/100} ${circ}`} transform="rotate(-90 60 60)"/></Svg><View style={s.donutText}><Text style={s.donutValue}>{pct}%</Text><Text style={s.donutLabel}>{label}</Text></View></View> }
export function MonoHeatmap({ values }: { values: number[] }) { const max=Math.max(...values,1); return <View style={s.heatmap} accessibilityLabel="Thirty day activity heatmap">{values.map((v,i)=><View key={i} style={[s.cell,{opacity:0.12+0.88*(v/max)}]}/>)}</View> }
const s=StyleSheet.create({axis:{flexDirection:"row",justifyContent:"space-between",marginTop:-22,paddingHorizontal:16},axisText:{color:"#7B8984",fontSize:11},labels:{flexDirection:"row",gap:14,paddingHorizontal:16},barLabel:{flex:1,color:"#6F7D78",fontSize:10,textAlign:"center"},donutWrap:{width:150,height:150,alignItems:"center",justifyContent:"center"},donutText:{position:"absolute",alignItems:"center"},donutValue:{color:ink,fontSize:24,fontWeight:"800"},donutLabel:{color:"#72807B",fontSize:10,fontWeight:"700",marginTop:2},heatmap:{flexDirection:"row",flexWrap:"wrap",gap:7},cell:{width:18,height:18,borderRadius:5,backgroundColor:green}});
