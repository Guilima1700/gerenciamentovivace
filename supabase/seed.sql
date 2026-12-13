-- Only non-sensitive initial reference data. Individual accounts are created by local:setup.
insert into private.locations(id,label) values ('f1dca5fe-6495-4303-911e-4214dffb7359','Cofre de treinamento') on conflict do nothing;

