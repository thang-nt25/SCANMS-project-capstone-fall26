import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import AdminProductPricingHubPage from '../../src/pages/admin/AdminProductPricingHubPage';
import '../../src/index.css';
createRoot(document.getElementById('root')!).render(<MemoryRouter initialEntries={['/admin/products-pricing?tab=moderation']}><QueryClientProvider client={new QueryClient()}><AdminProductPricingHubPage/></QueryClientProvider></MemoryRouter>);
