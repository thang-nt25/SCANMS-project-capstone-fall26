import { Toaster } from '../../src/components/ui/Toaster';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { CategoryEntryPolicySettings } from '../../src/components/product/CategoryEntryPolicySettings';
import '../../src/index.css';
import '../../src/components/product/product-workspace.css';
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><Toaster/><CategoryEntryPolicySettings/></QueryClientProvider>);
