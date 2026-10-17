"""Use the packaged render_docx raster pipeline with native Word PDF export.

Windows bundle has no LibreOffice. Native Word is used only for read-only
conversion; the reference/output DOCX is never saved by Word.
"""
import importlib.util
from pathlib import Path
import subprocess
import sys

SKILL = Path(r'C:\Users\Lenovo\.codex\plugins\cache\openai-primary-runtime\documents\26.1015.12040\skills\documents')
spec = importlib.util.spec_from_file_location('packaged_render_docx', SKILL / 'render_docx.py')
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)


def convert(doc_path, user_profile, convert_tmp_dir, stem, verbose=False):
    pdf = Path(convert_tmp_dir) / (Path(doc_path).stem + '.pdf')
    result = subprocess.run([
        'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
        str(Path(__file__).with_name('export_word_pdf.ps1')),
        '-InputPath', str(Path(doc_path).resolve()), '-OutputPath', str(pdf.resolve()),
    ], capture_output=True, text=True, timeout=180)
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    return str(pdf), result.stdout


renderer.convert_to_pdf = convert
sys.stdout.reconfigure(encoding='utf-8')
renderer.main()
