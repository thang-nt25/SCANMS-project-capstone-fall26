import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { z } from 'zod';
import { colors } from '../../theme/tokens';
import { useCommand, useResource } from '../common/shared';
import { ErrorNotice } from '../../components/ui';

const schema=z.array(z.object({
  myFeedback:z.object({id:z.string(),message:z.string(),at:z.string()}).nullish(),
  id:z.string(),code:z.string(),name:z.string(),reason:z.string(),effectiveAt:z.string(),
  changes:z.array(z.object({label:z.string(),before:z.number(),after:z.number(),delta:z.number()}))
}));
export function PolicyNoticeModal(){
  const notices=useResource('category-notices','/products/category-policy-notices',schema,true,60000);
  const [seen,setSeen]=useState<string[]>([]);
  const [now,setNow]=useState(Date.now);
  const item=notices.data?.find(n=>!seen.includes(n.id)&&Date.parse(n.effectiveAt)>now);
  useEffect(()=>{
    if(!item)return;
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[item]);
  if(!notices.isFetchedAfterMount||!item)return null;
  return <Notice key={item.id} item={item} now={now} close={()=>setSeen(list=>[...list,item.id])}/>;
}

function Notice({item,now,close}:{item:z.infer<typeof schema>[number];now:number;close:()=>void}){
  const [writing,setWriting]=useState(false);
  const [viewing,setViewing]=useState(false);
  const [revision,setRevision]=useState<string>();
  const mine=item.myFeedback;
  const [note,setNote]=useState('');
  const command=useCommand();
  const at=new Date(item.effectiveAt);
  const changes=item.changes.filter(c=>c.delta!==0);
  return <Modal transparent animationType="fade" onRequestClose={close}>
    <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS==='ios'?'padding':'height'}>
      <View style={s.card} accessibilityViewIsModal>
        <Text style={s.title}>Sắp thay đổi hoa hồng</Text>
        <Text style={s.bold}>{item.name}</Text>
        <ScrollView keyboardShouldPersistTaps="handled">
          <Text style={s.date}>Còn {Math.ceil((+at-now)/86400000)} ngày · Áp dụng từ {at.toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})} (GMT+7)</Text>
          {(changes.length?changes:item.changes).map(c=><View key={c.label} style={s.row}>
            <Text style={s.label}>{c.label}</Text><Text style={s.bold}>{c.before}% → {c.after}%</Text>
            <Text style={{color:c.delta<0?colors.danger:colors.strong}}>{c.delta>0?'+':''}{c.delta} điểm %</Text>
          </View>)}
          <Text style={s.copy}>Lý do điều chỉnh · {item.reason}</Text>
          <Text style={s.copy}>Giữ mức hiện tại đến ngày áp dụng. Đơn cũ và Deal đã ký giữ nguyên.</Text>
          {viewing&&mine&&!writing&&<View><Text style={s.bold}>Phản ánh của bạn</Text><Text>{mine.message}</Text>
            <Text>Cập nhật lúc {new Date(mine.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</Text></View>}
          {writing&&<TextInput style={s.input} multiline maxLength={1000} placeholder="Nhập phản ánh từ 5 ký tự" value={note} onChangeText={setNote}/>}
          <ErrorNotice error={command.error}/>
        </ScrollView>
        <View style={s.row}>
          <Pressable accessibilityRole="button" disabled={command.busy} onPress={()=>{
            if(writing)setWriting(false);
            else if(mine)setViewing(!viewing);
            else setWriting(true);
          }} style={s.button}><Text>{writing||viewing?'Quay lại':mine?'Xem phản ánh':'Gửi phản ánh'}</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={command.busy||(writing&&(note.trim().length<5||note.trim()===mine?.message))}
            style={[s.button,{backgroundColor:colors.brand,opacity:writing&&note.trim().length<5?.5:1}]}
            onPress={()=>{
              if(writing)void command.execute('/products/category-entry-policies/'+item.code+'/'+item.id+'/feedback','POST',{message:note.trim(),revisionId:revision},close);
              else if(viewing&&mine){setNote(mine.message);setRevision(mine.id);setWriting(true);}
              else close();
            }}>
            <Text style={s.bold}>{writing?(revision?'Lưu thay đổi':'Gửi cho Admin'):viewing?'Chỉnh sửa':'Đã hiểu'}</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const s=StyleSheet.create({
  overlay:{flex:1,backgroundColor:'rgba(35,29,21,.58)',justifyContent:'center',alignItems:'center',padding:14},
  card:{width:'100%',maxWidth:480,maxHeight:'84%',padding:16,gap:10,backgroundColor:colors.white,borderRadius:16},
  title:{fontSize:20,fontWeight:'700',color:colors.ink},bold:{color:colors.ink,fontWeight:'600'},
  label:{flexGrow:1,color:colors.muted},copy:{lineHeight:20,color:colors.ink,marginVertical:6},
  date:{backgroundColor:colors.soft,borderLeftColor:colors.brand,borderLeftWidth:4,padding:12,fontWeight:'600',lineHeight:22},
  row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8,paddingVertical:8,borderBottomWidth:1,borderColor:colors.line},
  input:{minHeight:70,padding:10,borderWidth:1,borderColor:colors.line,borderRadius:8},
  button:{flexGrow:1,alignItems:'center',justifyContent:'center',minHeight:44,borderRadius:8,backgroundColor:colors.sand}
});
