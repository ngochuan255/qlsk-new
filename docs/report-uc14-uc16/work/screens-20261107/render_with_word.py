"""Current packaged DOCX PNG renderer with native Word read-only PDF export."""
import importlib.util
from pathlib import Path
import os
import subprocess
import sys

SKILL=Path(r'C:\Users\Lenovo\.codex\plugins\cache\openai-primary-runtime\documents\26.1105.12137\skills\documents')
DEPS=Path(r'C:\Users\Lenovo\.cache\codex-runtimes\codex-primary-runtime\dependencies')
os.environ['PATH']=str(DEPS/'native/poppler/Library/bin')+os.pathsep+os.environ.get('PATH','')
spec=importlib.util.spec_from_file_location('packaged_render_docx',SKILL/'render_docx.py')
renderer=importlib.util.module_from_spec(spec);spec.loader.exec_module(renderer)

def convert(doc_path,user_profile,convert_tmp_dir,stem,verbose=False):
    pdf=Path(convert_tmp_dir)/(Path(doc_path).stem+'.pdf')
    helper=Path(__file__).resolve().parent.parent/'export_word_pdf.ps1'
    result=subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(helper),'-InputPath',str(Path(doc_path).resolve()),'-OutputPath',str(pdf.resolve())],capture_output=True,text=True,timeout=180)
    if result.returncode:raise RuntimeError(result.stdout+result.stderr)
    return str(pdf),result.stdout

renderer.convert_to_pdf=convert
sys.stdout.reconfigure(encoding='utf-8')
renderer.main()
