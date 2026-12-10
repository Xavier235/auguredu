import pathlib
p=pathlib.Path("v53_edit.py"); t=p.read_text()
t=t.replace("rep2('className={`h-8 rounded-full px-3 py-0 text-[11px] font-semibold',\n     'className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold')",
"rep2('className={`h-8 rounded-full px-3 py-0 text-sm font-semibold',\n     'className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold')")
p.write_text(t); print("fixed")
