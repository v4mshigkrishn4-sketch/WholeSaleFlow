insert into public.categories(name,description) values
('General','General merchandise'),
('Packaging','Packaging and shipping supplies'),
('Food & Beverage','Food and beverage wholesale products'),
('Office Supplies','Office and workplace supplies')
on conflict (name) do nothing;
