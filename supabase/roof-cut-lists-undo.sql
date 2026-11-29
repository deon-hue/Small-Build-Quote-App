-- roof-cut-lists-undo.sql — removes the Roof cutting list table. Every saved cutting list is DELETED. Nothing else is touched.
DROP TABLE IF EXISTS public.roof_cut_lists;
