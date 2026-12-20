import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { cosmeticGroupHints, cosmeticHints, findWrittenProductHighlights, ingredientSuggestions, productHighlightOptions } from '../../utils/product-highlight-options';
import { HighlightImagePicker } from './HighlightImagePicker';

const CUSTOM = 'Khác — nhập tay';

export function ProductKeyActivesInput({ value, onChange, source, ingredients, onIngredients, labelInfo, onLabelInfo, active, category, title, group, labelText, images }: {
  title:string; group:string; labelText:string; images:string[];
  ingredients: string; onIngredients: (value:string)=>void;
  labelInfo: string; onLabelInfo: (value:string)=>void;
  value: string; onChange: (value: string) => void; source: string; active: boolean; category: string;
}) {
  const id = useId();
  const config = productHighlightOptions(category);
  const [photo,setPhoto]=useState<{url:string;items:string[]}>({url:'',items:[]});
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(true);
  const [cursor, setCursor] = useState(-1);
  const edited = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [manual,setManual] = useState(false);
  useEffect(() => {
    if (active && !config.fromIngredients && !value.trim() && !edited.current) {
      const detected = findWrittenProductHighlights(source, productHighlightOptions(category).presets);
      if (detected) onChange(detected);
    }
  }, [active, value, source, onChange, category, config.fromIngredients]);
  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);
  const [typing, setTyping] = useState(false);
  // Keep decimal commas in concentrations such as "Allantoin 0,5%".
  const tags = value ? value.split(/,\s+/) : [];
  const draft = typing ? tags.pop() ?? '' : '';
  const query = draft.trim().toLocaleLowerCase();
  const commit = (items:string[]) => {
    const unique = new Map<string,string>();
    for(const part of items) {
      const name=part.trim();
      if(name) unique.set(name.toLocaleLowerCase(),name);
    }
    onChange([...unique.values()].join(', '));
    setManual(false);
    setTyping(false);
    setCursor(-1);
    setOpen(false);
  };
  const key = (name:string)=>name.replace(/\s+\d+(?:[.,]\d+)?\s*%$/,'').toLocaleLowerCase();
  const selected = new Set(tags.map(key));
  const choices = new Map<string,string>();
  const add = (from:string,items:readonly string[])=>{
    for(const item of items) {
      if(selected.has(key(item)))continue;
      selected.add(key(item));
      if(showAll || !query || item.toLocaleLowerCase().includes(query))choices.set(item,from);
    }
  };
  if(config.fromIngredients) {
    if(images.includes(photo.url))add('Từ ảnh đã chọn',photo.items);
    add('Từ thành phần đã nhập',ingredientSuggestions(ingredients,config.presets));
    add('Từ ảnh nhãn',cosmeticHints(labelText,config.presets));
    add('Từ tên sản phẩm',cosmeticHints(title,config.presets));
    if(!ingredients.trim() && !choices.size && !photo.items.length && !/không chứa|without|free of|-free/iu.test(title+' '+labelText))
      add('Tham khảo theo nhóm',cosmeticGroupHints(group,title));
  } else add('',config.presets);
  const options = [...choices.keys(), CUSTOM];
  const quick = [...choices.entries()].slice(0,5);
  const sources = [...new Set(quick.map(([,source])=>source))];
  const focusForManualEntry = () => {
    input.current?.focus();
    setManual(true);
    setOpen(false);
    setCursor(-1);
  };
  const choose = (item: string) => {
    if (item === CUSTOM) { edited.current = true; focusForManualEntry(); return; }
    edited.current = true;
    commit([...tags,item]);
  };
  const readPhoto = (url:string,items:string[],fields?:{ingredients?:string;labelInfo?:string})=>{
    setPhoto({url,items});
    if(!fields || !active || !images.includes(url))return;
    const missing=items.filter(item=>![...tags,draft].some(tag=>key(tag)===key(item)));
    if(missing.length && [value,...missing].join(', ').length<=4000)commit([...tags,draft,...missing]);
    if(fields.ingredients)onIngredients(fields.ingredients.slice(0,2000));
    if(fields.labelInfo && fields.labelInfo!==labelInfo)onLabelInfo(fields.labelInfo.slice(0,2000));
  };
  return <>
  <div className="spec-highlight-heading">
    <span>{config.label} <small className="product-highlight-optional">(Tùy chọn)</small></span>
  </div>
  {config.fromIngredients && (images.length>0 || quick.length>0) && <div className="spec-assist">
    {images.length>0 && <HighlightImagePicker images={images} presets={config.presets}
      onSelect={readPhoto}/>}
    <div className="spec-quick-hints" role="group" aria-label="Gợi ý hoạt chất">
      {sources.map(source=><div className="spec-hint-row" key={source}>
        <span>{source}</span>
        {quick.filter(([,from])=>from===source).map(([item])=>
          <button key={item} type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>choose(item)}
            aria-label={'Thêm '+item}><Plus size={13} aria-hidden/>{item}</button>)}
      </div>)}
      {!quick.length && <span>{tags.length?'Không còn gợi ý khác.':'Nhập thành phần hoặc đọc ảnh nhãn để xem gợi ý.'}</span>}
      {choices.size>quick.length && <button type="button" onClick={()=>{
        root.current?.querySelector('input')?.focus();
        setOpen(true);
      }}>Xem thêm ({choices.size-quick.length})</button>}
    </div>
  </div>}
  <div ref={root} className="product-actives-control" onClick={event=>{
    if(event.target===event.currentTarget) input.current?.click();
  }} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
      setManual(false);
      if(typing) commit([...tags,draft]);
      setOpen(false);
    }
  }}>
    {tags.map((tag,index)=><span key={index} className="spec-chip">
      <button type="button" aria-label={'Sửa '+tag} onClick={()=>{
        edited.current=true;
        onChange([...tags.filter((_,i)=>i!==index),draft,tag].filter(Boolean).join(', '));
        setTyping(true);
        focusForManualEntry();
      }}>{tag}</button>
      <button type="button" aria-label={'Xóa '+tag} onClick={()=>{
        edited.current=true;
        commit([...tags.filter((_,i)=>i!==index),draft]);
      }}><X size={13}/></button>
    </span>)}
    {tags.length>0 && !typing && !manual && <button type="button" className="spec-add-highlight"
      aria-expanded={open} aria-controls={`${id}-options`}
      onClick={()=>{
        input.current?.focus();
        setCursor(-1);
        setShowAll(true);
        setOpen(true);
      }}>
      <Plus size={14} aria-hidden/>{config.fromIngredients?'Thêm hoạt chất':'Thêm đặc điểm'}
    </button>}
    <input ref={input} id={id} aria-label={config.label} role="combobox" aria-autocomplete="list"
      aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && cursor >= 0 ? `${id}-${cursor}` : undefined}
      value={draft} maxLength={500} autoComplete="off" placeholder={manual ? 'Nhập tên rồi nhấn Enter' : tags.length ? '' : config.placeholder}
      onClick={() => { input.current?.focus(); setOpen(!manual); setShowAll(!draft); }}
      onFocus={() => { setOpen(true); setShowAll(true); }} onChange={event => {
        edited.current = true;
        const next=event.target.value;
        onChange([...tags,next].filter(Boolean).join(', '));
        setTyping(Boolean(next)); setOpen(true); setShowAll(false); setCursor(-1);
      }} onKeyDown={event => {
        if(event.nativeEvent.isComposing)return;
        if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); setOpen(true);
          setCursor(index => options.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length : -1);
        }
        if (event.key === 'Enter') {
          event.preventDefault(); if (open && cursor >= 0 && options[cursor]) choose(options[cursor]); else commit([...tags,draft]);
        }
      }}/>
    {value && <button type="button" className="product-actives-clear" aria-label={`Xóa ${config.label.toLocaleLowerCase('vi-VN')}`}
      onClick={() => { edited.current = true; setTyping(false); onChange(''); focusForManualEntry(); }}><X size={14}/></button>}
    <button type="button" className="product-actives-toggle" aria-label={`Chọn ${config.label.toLocaleLowerCase('vi-VN')}`} aria-expanded={open}
      onClick={() => { setOpen(!open); setShowAll(true); setCursor(-1); }}><ChevronDown size={15}/></button>
    {open && <div id={`${id}-options`} role="listbox" aria-label={`Gợi ý ${config.label.toLocaleLowerCase('vi-VN')}`} className="product-actives-options">
      {options.map((item, index) => <Fragment key={item}>
        {choices.get(item) && choices.get(item)!==choices.get(options[index-1]) && <small>{choices.get(item)}</small>}
        <button id={`${id}-${index}`} type="button" role="option"
        aria-selected={index === cursor} onMouseDown={event => event.preventDefault()} onClick={() => choose(item)}>
        {item}
      </button></Fragment>)}
      <small>{config.fromIngredients
        ? choices.size ? 'Đối chiếu với nhãn trước khi chọn.'
          : 'Chọn ảnh có bảng thành phần hoặc nhập tay theo nhãn.'
        : 'Theo nhãn hoặc tài liệu sản phẩm. Có thể nhập tay và sửa lại.'}</small>
    </div>}
  </div>
  </>;
}
