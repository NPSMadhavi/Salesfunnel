import prisma from '../prisma/client';

export const SUPPORTED_CURRENCIES = ['SGD', 'USD', 'EUR', 'GBP', 'MYR', 'INR', 'AUD', 'JPY', 'CNY'] as const;

export const roundCurrency = (value: number): number => {
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

export interface CompanyConfigDTO {
  id: string;
  legalCompanyName: string;
  companyDescription: string | null;
  uen: string;
  gstRegistrationNumber: string;
  registeredAddress: string;
  country: string;
  financeEmail: string;
  salesEmail: string;
  defaultCurrency: string;
  gstRate: number;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export const getCompanyConfig = async (): Promise<CompanyConfigDTO> => {
  let config = await prisma.companyConfig.findUnique({ where: { id: 'default' } });
  if (!config) {
    config = await prisma.companyConfig.create({
      data: {
        id: 'default',
        legalCompanyName: 'HEXACHEM (SINGAPORE) PTE. LTD.',
        companyDescription: 'High Purity Industrial Solvents, Polymers & Specialty Additives',
        uen: '201912345M',
        gstRegistrationNumber: 'M90371284X',
        registeredAddress: '',
        country: 'Singapore',
        financeEmail: 'finance@hexachem.com.sg',
        salesEmail: 'sales@hexachem.com.sg',
        defaultCurrency: 'SGD',
        gstRate: 9.0,
      },
    });
  }
  return {
    ...config,
    gstRate: Number(config.gstRate),
  };
};
