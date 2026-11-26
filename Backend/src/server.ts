import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import swaggerUi from 'swagger-ui-express';

dotenv.config();

import authRoutes from './modules/authentication/auth.routes';
import appARoutes from './modules/integrations/appA.routes';
import productRoutes from './modules/products/products.routes';
import customerRoutes from './modules/customers/customers.routes';
import leadRoutes from './modules/leads/leads.routes';
import opportunityRoutes from './modules/opportunities/opportunities.routes';
import quotationRoutes from './modules/quotations/quotations.routes';
import orderRoutes from './modules/orders/orders.routes';
import approvalRoutes from './modules/approvals/approvals.routes';
import financeRoutes from './modules/finance/finance.routes';
import inventoryRoutes from './modules/inventory/inventory.routes';
import procurementRoutes from './modules/procurement/procurement.routes';
import logisticsRoutes from './modules/logistics/logistics.routes';
import deliveryRoutes from './modules/delivery/delivery.routes';
import returnRoutes from './modules/returns/returns.routes';
import commissionRoutes from './modules/commissions/commissions.routes';
import reportRoutes from './modules/reports/reports.routes';
import notificationRoutes from './modules/notifications/notifications.routes';
import employeeRoutes from './modules/employees/employees.routes';
import adminRoutes from './modules/admin/admin.routes';
import funnelRoutes from './modules/funnel/funnel.routes';

import { errorHandler } from './middleware/errorHandler';

const app = express();
const PORT = Number(process.env.PORT) || 8088;

// Security & Parsing
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static Document Storage (PDFs, SDS, PODs)
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Swagger API Documentation Spec
const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'Hexachem Application B - Sales Funnel & Order-to-Cash API',
    version: '1.0.0',
    description: 'Complete B2B Sales Funnel, CRM, Sales Operations, Order Management, Finance, Inventory, Procurement, Logistics, POD, and Commission Eligibility APIs.',
  },
  servers: [{ url: '/api', description: 'API Gateway' }],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ BearerAuth: [] }],
};

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ONLINE',
    service: 'Hexachem Sales Funnel Application B',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/integrations', appARoutes);
app.use('/api/products', productRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/opportunities', opportunityRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/procurement', procurementRoutes);
app.use('/api/logistics', logisticsRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/returns', returnRoutes);
app.use('/api/commissions', commissionRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/funnel', funnelRoutes);

// Centralized Error Handling
app.use(errorHandler);

const isTesting =
  process.env.NODE_ENV === 'test' ||
  process.env.NODE_ENV === 'testing' ||
  process.env.TEST_MODE === 'true' ||
  process.argv.some((arg) => arg.includes('test'));

if (!isTesting) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Hexachem Application B Backend running on http://localhost:${PORT}`);
    console.log(`📖 Swagger API documentation available at http://localhost:${PORT}/api-docs`);
  });
}

export default app;
