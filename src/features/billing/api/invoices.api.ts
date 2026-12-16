import { apiClient } from '@/services/api/apiClient';
import { contractPdf } from '@/shared/utils/documentBlob';
import { InvoiceDto, ListInvoicesQuery } from '../types/invoice';



export const invoicesApi = {
  getInvoices: async (query?: ListInvoicesQuery): Promise<InvoiceDto[]> => {
    try {
      const res = await apiClient.get<InvoiceDto[]>('/billing/invoices', { params: query });
      if (Array.isArray(res)) {
        return res;
      }
      return [];
    } catch {
      return [];
    }
  },

  getInvoiceById: async (id: string): Promise<InvoiceDto> => {
    return apiClient.get<InvoiceDto>(`/billing/invoices/${id}`);
  },

  downloadReceiptPdf: async (id: string): Promise<Blob> => {
    return contractPdf(
      apiClient.get<Blob>(`/billing/invoices/${encodeURIComponent(id)}/receipt.pdf`, {
        responseType: 'blob',
      }),
    );
  },
};
