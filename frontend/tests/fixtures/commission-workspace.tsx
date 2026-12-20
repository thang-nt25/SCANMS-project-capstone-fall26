import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CommissionPolicyWorkspace } from '../../src/components/product/CommissionPolicyWorkspace';
import '../../src/index.css';
import { PolicyAlerts } from '../../src/components/product/PolicyAlerts';
const role = new URLSearchParams(location.search).get('role') || 'COLLABORATOR';
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><CommissionPolicyWorkspace/><PolicyAlerts userId="fixture" role={role}/></QueryClientProvider>);
