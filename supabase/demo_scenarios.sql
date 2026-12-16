-- WholeSaleFlow realistic demo scenarios.
-- Safe to re-run: records use WF-DEMO-* keys and are inserted only when missing.
-- All names, contact details and transactions below are fictional.

insert into public.categories(name,description) values
('Beverages','Wholesale beverages and pantry supplies'),
('Cleaning','Commercial cleaning and hygiene supplies'),
('Electronics','Small business electronics and accessories'),
('Safety','Workplace safety and protective equipment'),
('Stationery','Office stationery and consumables')
on conflict(name) do nothing;

insert into public.products(category_id,name,sku,description,unit,unit_price,cost_price,quantity_on_hand,reorder_level,is_active)
select c.id,v.name,v.sku,v.description,v.unit,v.price,v.cost,0,v.reorder,true
from (values
('Beverages','Mineral Water 1L','WF-DEMO-001','Packaged drinking water, 12 bottles per case','case',180::numeric,125::numeric,15),
('Beverages','Ground Coffee 500g','WF-DEMO-002','Medium roast ground coffee','pack',320,235,12),
('Cleaning','Floor Cleaner 5L','WF-DEMO-003','Concentrated commercial floor cleaner','can',460,330,10),
('Cleaning','Hand Wash 5L','WF-DEMO-004','Bulk liquid hand wash refill','can',520,375,10),
('Electronics','Wireless Barcode Scanner','WF-DEMO-005','USB wireless barcode scanner','unit',2450,1850,5),
('Electronics','Thermal Receipt Roll','WF-DEMO-006','80mm thermal paper roll','box',780,560,8),
('Safety','Nitrile Gloves (100)','WF-DEMO-007','Powder-free disposable gloves','box',390,270,12),
('Safety','Safety Helmet','WF-DEMO-008','Adjustable industrial safety helmet','unit',680,490,8),
('Stationery','A4 Copier Paper','WF-DEMO-009','80 GSM A4 copier paper, 5 reams','ream-pack',1120,870,15),
('Stationery','Permanent Marker Set','WF-DEMO-010','Pack of 10 assorted permanent markers','pack',210,145,10)
) v(category,name,sku,description,unit,price,cost,reorder)
join public.categories c on c.name=v.category
where not exists(select 1 from public.products p where p.sku=v.sku);

insert into public.customers(name,email,phone,billing_address,shipping_address,tax_number,credit_limit)
select * from (values
('Apex Office Mart','apex.office@example.demo','+91-80-4000-1001','Indiranagar, Bengaluru','Indiranagar, Bengaluru','29AABCA1001A1Z1',150000::numeric),
('Green Basket Retail','green.basket@example.demo','+91-80-4000-1002','Jayanagar, Bengaluru','Jayanagar, Bengaluru','29AABCG1002B1Z2',90000),
('Metro Cafe Supplies','metro.cafe@example.demo','+91-80-4000-1003','MG Road, Bengaluru','MG Road, Bengaluru','29AABCM1003C1Z3',125000),
('Northstar Facilities','northstar.fac@example.demo','+91-80-4000-1004','Hebbal, Bengaluru','Hebbal, Bengaluru','29AABCN1004D1Z4',75000),
('Bright School Stores','bright.school@example.demo','+91-80-4000-1005','Malleshwaram, Bengaluru','Malleshwaram, Bengaluru','29AABCB1005E1Z5',110000),
('Cityline Traders','cityline.traders@example.demo','+91-80-4000-1006','Peenya, Bengaluru','Peenya, Bengaluru','29AABCC1006F1Z6',60000),
('Orchid Hospitality','orchid.hospitality@example.demo','+91-80-4000-1007','Whitefield, Bengaluru','Whitefield, Bengaluru','29AABCO1007G1Z7',180000),
('Pioneer Safety Works','pioneer.safety@example.demo','+91-80-4000-1008','Bommasandra, Bengaluru','Bommasandra, Bengaluru','29AABCP1008H1Z8',95000)
) v(name,email,phone,billing_address,shipping_address,tax_number,credit_limit)
where not exists(select 1 from public.customers c where c.email=v.email);

insert into public.suppliers(name,email,phone,address,tax_number,notes)
select * from (values
('Kaveri Wholesale Distributors','orders@kaveri.example.demo','+91-80-4100-2001','Peenya Industrial Area, Bengaluru','29AAACK2001A1Z1','General merchandise and beverages'),
('CleanPro Industries','sales@cleanpro.example.demo','+91-80-4100-2002','Bommasandra, Bengaluru','29AAACC2002B1Z2','Cleaning and hygiene products'),
('ByteSource Technologies','supply@bytesource.example.demo','+91-80-4100-2003','Electronic City, Bengaluru','29AAACB2003C1Z3','Scanners and POS accessories'),
('SafeStep Enterprises','orders@safestep.example.demo','+91-80-4100-2004','Rajajinagar, Bengaluru','29AAACS2004D1Z4','Safety and protective equipment'),
('PaperTrail Supplies','sales@papertrail.example.demo','+91-80-4100-2005','Yeshwanthpur, Bengaluru','29AAACP2005E1Z5','Paper and stationery')
) v(name,email,phone,address,tax_number,notes)
where not exists(select 1 from public.suppliers s where s.email=v.email);

insert into public.stock_movements(product_id,movement_type,quantity_delta,reference_type,notes)
select p.id,'opening',v.qty,'demo_seed','Demo opening balance for scenario testing'
from (values ('WF-DEMO-001',70),('WF-DEMO-002',45),('WF-DEMO-003',32),('WF-DEMO-004',28),
('WF-DEMO-005',12),('WF-DEMO-006',55),('WF-DEMO-007',80),('WF-DEMO-008',24),
('WF-DEMO-009',65),('WF-DEMO-010',90)) v(sku,qty)
join public.products p on p.sku=v.sku
where not exists(select 1 from public.stock_movements m where m.product_id=p.id and m.reference_type='demo_seed' and m.movement_type='opening');

insert into public.purchase_orders(supplier_id,order_number,status,order_date,expected_date,subtotal,tax_total,total,notes)
select s.id,v.order_number,v.status::public.wf_order_status,current_date-v.days_ago,current_date+v.days_until,v.subtotal,v.tax,v.subtotal+v.tax,v.notes
from (values
('WF-DEMO-PO-001','Kaveri Wholesale Distributors','fulfilled',42,0,38500::numeric,6930::numeric,'Received in full; routine replenishment'),
('WF-DEMO-PO-002','CleanPro Industries','partially_fulfilled',28,3,22400,4032,'Partial receipt; remaining cartons expected'),
('WF-DEMO-PO-003','ByteSource Technologies','processing',14,8,51800,9324,'Supplier confirmed; awaiting dispatch'),
('WF-DEMO-PO-004','SafeStep Enterprises','confirmed',9,12,19600,3528,'Confirmed order for safety supplies'),
('WF-DEMO-PO-005','PaperTrail Supplies','submitted',5,15,31200,5616,'Submitted for supplier confirmation'),
('WF-DEMO-PO-006','Kaveri Wholesale Distributors','draft',1,20,14600,2628,'Draft replenishment awaiting approval'),
('WF-DEMO-PO-007','CleanPro Industries','cancelled',60,0,9800,1764,'Cancelled due to revised demand')
) v(order_number,supplier_name,status,days_ago,days_until,subtotal,tax,notes)
join public.suppliers s on s.name=v.supplier_name
where not exists(select 1 from public.purchase_orders po where po.order_number=v.order_number);

insert into public.purchase_order_items(purchase_order_id,product_id,quantity,unit_cost)
select po.id,p.id,v.qty,v.unit_cost
from (values
('WF-DEMO-PO-001','WF-DEMO-001',100,125::numeric),('WF-DEMO-PO-001','WF-DEMO-002',50,235),
('WF-DEMO-PO-002','WF-DEMO-003',40,330),('WF-DEMO-PO-002','WF-DEMO-004',20,375),
('WF-DEMO-PO-003','WF-DEMO-005',12,1850),('WF-DEMO-PO-003','WF-DEMO-006',30,560),
('WF-DEMO-PO-004','WF-DEMO-007',40,270),('WF-DEMO-PO-004','WF-DEMO-008',20,490),
('WF-DEMO-PO-005','WF-DEMO-009',30,870),('WF-DEMO-PO-005','WF-DEMO-010',50,145),
('WF-DEMO-PO-006','WF-DEMO-001',40,125),('WF-DEMO-PO-006','WF-DEMO-003',10,330),
('WF-DEMO-PO-007','WF-DEMO-004',20,375)
) v(order_number,sku,qty,unit_cost)
join public.purchase_orders po on po.order_number=v.order_number
join public.products p on p.sku=v.sku
where not exists(select 1 from public.purchase_order_items i where i.purchase_order_id=po.id and i.product_id=p.id);

insert into public.stock_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,notes)
select p.id,'purchase',v.received,'purchase_order',po.id,
case when v.received<v.ordered then 'Demo partial receipt against purchase order' else 'Demo goods received against purchase order' end
from (values
('WF-DEMO-PO-001','WF-DEMO-001',100,100),('WF-DEMO-PO-001','WF-DEMO-002',50,50),
('WF-DEMO-PO-002','WF-DEMO-003',40,18),('WF-DEMO-PO-002','WF-DEMO-004',20,0),
('WF-DEMO-PO-004','WF-DEMO-007',40,40),('WF-DEMO-PO-004','WF-DEMO-008',20,20)
) v(order_number,sku,ordered,received)
join public.purchase_orders po on po.order_number=v.order_number
join public.products p on p.sku=v.sku
where v.received>0 and not exists(select 1 from public.stock_movements m where m.reference_type='purchase_order' and m.reference_id=po.id and m.product_id=p.id and m.notes like 'Demo%');

insert into public.sales_orders(customer_id,order_number,status,order_date,due_date,subtotal,tax_total,discount_total,total,payment_status,notes)
select c.id,v.order_number,v.status::public.wf_order_status,current_date-v.days_ago,current_date+v.due_days,v.subtotal,v.tax,v.discount,v.subtotal+v.tax-v.discount,v.payment_status::public.wf_payment_status,v.notes
from (values
('WF-DEMO-SO-001','Apex Office Mart','fulfilled',45,-15,18000::numeric,3240,500,'paid','Delivered in full; repeat office supply order'),
('WF-DEMO-SO-002','Green Basket Retail','fulfilled',38,-8,9600,1728,0,'paid','Delivered in full; retail replenishment'),
('WF-DEMO-SO-003','Metro Cafe Supplies','partially_fulfilled',25,5,14500,2610,300,'partial','Part shipment delivered; balance pending'),
('WF-DEMO-SO-004','Northstar Facilities','processing',18,10,7800,1404,0,'pending','Picking and packing in progress'),
('WF-DEMO-SO-005','Bright School Stores','confirmed',12,18,22400,4032,1000,'pending','Confirmed for scheduled delivery'),
('WF-DEMO-SO-006','Cityline Traders','submitted',8,22,6300,1134,0,'pending','Awaiting sales confirmation'),
('WF-DEMO-SO-007','Orchid Hospitality','draft',2,28,19800,3564,0,'pending','Draft quotation not yet submitted'),
('WF-DEMO-SO-008','Pioneer Safety Works','fulfilled',32,-2,15600,2808,0,'paid','Delivered safety equipment'),
('WF-DEMO-SO-009','Apex Office Mart','fulfilled',20,10,11200,2016,200,'partial','Partially paid; balance outstanding'),
('WF-DEMO-SO-010','Green Basket Retail','cancelled',16,0,5400,972,0,'refunded','Cancelled by customer before dispatch'),
('WF-DEMO-SO-011','Metro Cafe Supplies','fulfilled',10,20,8400,1512,0,'failed','Delivery complete; payment attempt failed'),
('WF-DEMO-SO-012','Orchid Hospitality','confirmed',4,26,13200,2376,600,'pending','Large hospitality replenishment')
) v(order_number,customer_name,status,days_ago,due_days,subtotal,tax,discount,payment_status,notes)
join public.customers c on c.name=v.customer_name
where not exists(select 1 from public.sales_orders so where so.order_number=v.order_number);

insert into public.sales_order_items(sales_order_id,product_id,quantity,unit_price)
select so.id,p.id,v.qty,v.price
from (values
('WF-DEMO-SO-001','WF-DEMO-009',10,1120::numeric),('WF-DEMO-SO-002','WF-DEMO-001',40,180),
('WF-DEMO-SO-003','WF-DEMO-002',20,320),('WF-DEMO-SO-003','WF-DEMO-006',10,780),
('WF-DEMO-SO-004','WF-DEMO-003',12,460),('WF-DEMO-SO-005','WF-DEMO-010',40,210),
('WF-DEMO-SO-006','WF-DEMO-004',10,520),('WF-DEMO-SO-007','WF-DEMO-005',6,2450),
('WF-DEMO-SO-008','WF-DEMO-008',1,680),('WF-DEMO-SO-009','WF-DEMO-007',20,390),('WF-DEMO-SO-010','WF-DEMO-002',10,320),
('WF-DEMO-SO-011','WF-DEMO-006',10,780),('WF-DEMO-SO-012','WF-DEMO-008',10,680)
) v(order_number,sku,qty,price)
join public.sales_orders so on so.order_number=v.order_number
join public.products p on p.sku=v.sku
where not exists(select 1 from public.sales_order_items i where i.sales_order_id=so.id and i.product_id=p.id);

insert into public.stock_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,notes)
select p.id,'sale',-v.shipped,'sales_order',so.id,'Demo fulfilment shipment'
from (values
('WF-DEMO-SO-001','WF-DEMO-009',10),('WF-DEMO-SO-002','WF-DEMO-001',40),
('WF-DEMO-SO-003','WF-DEMO-002',12),('WF-DEMO-SO-003','WF-DEMO-006',5),
('WF-DEMO-SO-009','WF-DEMO-007',20),('WF-DEMO-SO-011','WF-DEMO-006',10)
) v(order_number,sku,shipped)
join public.sales_orders so on so.order_number=v.order_number
join public.products p on p.sku=v.sku
where not exists(select 1 from public.stock_movements m where m.reference_type='sales_order' and m.reference_id=so.id and m.product_id=p.id and m.movement_type='sale' and m.notes='Demo fulfilment shipment');

insert into public.invoices(sales_order_id,invoice_number,issued_at,due_at,total,status)
select so.id,'WF-DEMO-INV-'||lpad(v.n::text,3,'0'),so.order_date,so.order_date+30,so.total,v.invoice_status::public.wf_payment_status
from (values
('WF-DEMO-SO-001',1,'paid'),('WF-DEMO-SO-002',2,'paid'),('WF-DEMO-SO-003',3,'partial'),
('WF-DEMO-SO-004',4,'pending'),('WF-DEMO-SO-005',5,'pending'),('WF-DEMO-SO-008',8,'paid'),
('WF-DEMO-SO-009',9,'partial'),('WF-DEMO-SO-010',10,'refunded'),('WF-DEMO-SO-011',11,'failed'),('WF-DEMO-SO-012',12,'pending')
) v(order_number,n,invoice_status)
join public.sales_orders so on so.order_number=v.order_number
where not exists(select 1 from public.invoices i where i.sales_order_id=so.id);

update public.sales_orders so set subtotal=x.item_total,tax_total=round(x.item_total*0.18,2),
total=x.item_total+round(x.item_total*0.18,2)-so.discount_total
from (select sales_order_id,sum(line_total)::numeric(14,2) item_total from public.sales_order_items group by sales_order_id) x
where so.id=x.sales_order_id and so.order_number like 'WF-DEMO-SO-%';

update public.purchase_orders po set subtotal=x.item_total,tax_total=round(x.item_total*0.18,2),
total=x.item_total+round(x.item_total*0.18,2)
from (select purchase_order_id,sum(line_total)::numeric(14,2) item_total from public.purchase_order_items group by purchase_order_id) x
where po.id=x.purchase_order_id and po.order_number like 'WF-DEMO-PO-%';

update public.invoices i set total=so.total from public.sales_orders so
where i.sales_order_id=so.id and so.order_number like 'WF-DEMO-SO-%';

insert into public.payments(invoice_id,amount,payment_method,reference,paid_at)
select i.id,case when v.reference in ('DEMO-PAY-001','DEMO-PAY-002','DEMO-PAY-008','DEMO-PAY-010-ORIGINAL') then i.total else round(i.total*0.45,2) end,
v.method,v.reference,current_date-v.days_ago
from (values
('WF-DEMO-INV-001','bank_transfer','DEMO-PAY-001',40),
('WF-DEMO-INV-002','upi','DEMO-PAY-002',34),
('WF-DEMO-INV-003','bank_transfer','DEMO-PAY-003-PART',18),
('WF-DEMO-INV-008','upi','DEMO-PAY-008',28),
('WF-DEMO-INV-009','bank_transfer','DEMO-PAY-009-PART',12),
('WF-DEMO-INV-010','upi','DEMO-PAY-010-ORIGINAL',16)
) v(invoice_number,method,reference,days_ago)
join public.invoices i on i.invoice_number=v.invoice_number
where not exists(select 1 from public.payments p where p.reference=v.reference);

update public.payments p set amount=case
when p.reference in ('DEMO-PAY-001','DEMO-PAY-002','DEMO-PAY-008') then i.total
else round(i.total*0.45,2) end
from public.invoices i where p.invoice_id=i.id and p.reference like 'DEMO-PAY-%';

-- Deliberate low-stock and stockout examples for the inventory workspace.
insert into public.stock_movements(product_id,movement_type,quantity_delta,reference_type,notes)
select p.id,'adjustment',v.delta,'demo_seed',v.note
from (values
('WF-DEMO-005',-9,'Demo cycle count correction: low stock scenario'),
('WF-DEMO-010',-90,'Demo demand spike: out-of-stock scenario')
) v(sku,delta,note)
join public.products p on p.sku=v.sku
where not exists(select 1 from public.stock_movements m where m.product_id=p.id and m.reference_type='demo_seed' and m.notes=v.note);

update public.invoices set due_at=issued_at+7 where invoice_number='WF-DEMO-INV-004';
