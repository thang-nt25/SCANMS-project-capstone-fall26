import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VndPriceInput } from '../../src/components/product/VndPriceInput';
function App() {
  const [value, setValue] = useState<number | ''>(150000);
  return <><VndPriceInput id="price" value={value} onValueChange={text => setValue(text === '' ? '' : Number(text))}/><output>{value}</output></>;
}
createRoot(document.getElementById('root')!).render(<App/>);
