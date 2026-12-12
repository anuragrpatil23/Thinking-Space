"""
API endpoints for vault management tools.
"""

from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.tools.pdf_to_markdown import PdfConvertOptions, pdf_to_markdown, convert_pdf_file
from app.services.lego_blocks.vault_constants_block import EXCLUDED_DIRS
from app.services.lego_blocks.vault_path_block import get_vault_root_block

router = APIRouter()

# Vault root path — read from THINK_SPACE_VAULT_ROOT (or legacy LTM_VAULT_ROOT/LTM_PILOT_VAULT_ROOT).
VAULT_ROOT = get_vault_root_block()


# =============================================================================
# PDF to Markdown
# =============================================================================

class PdfToMarkdownRequest(BaseModel):
    input_path: str = Field(..., description="Path to the PDF file (relative to vault root)")
    output_path: Optional[str] = Field(None, description="Output path (defaults to same name with .md)")
    options: Optional[dict] = Field(
        default_factory=dict,
        description="Conversion options",
        examples=[{
            "preserve_layout": True,
            "page_breaks": True
        }]
    )


class PdfToMarkdownResponse(BaseModel):
    success: bool
    output_path: str
    preview: str
    page_count: int
    message: str


class PdfPreviewRequest(BaseModel):
    input_path: str
    options: Optional[dict] = Field(default_factory=dict)


class PdfPreviewResponse(BaseModel):
    preview: str
    page_count: int
    total_chars: int


@router.post("/pdf-to-markdown/preview", response_model=PdfPreviewResponse)
async def preview_pdf(request: PdfPreviewRequest):
    """Preview PDF to markdown conversion."""
    try:
        input_path = VAULT_ROOT / request.input_path
        if not input_path.exists():
            raise HTTPException(status_code=404, detail=f"File not found: {request.input_path}")

        opts = PdfConvertOptions(
            preserve_layout=request.options.get("preserve_layout", True),
            page_breaks=request.options.get("page_breaks", True),
        )

        import fitz
        doc = fitz.open(input_path)
        page_count = len(doc)
        doc.close()

        markdown = pdf_to_markdown(input_path, opts)

        return PdfPreviewResponse(
            preview=markdown[:3000] + ("..." if len(markdown) > 3000 else ""),
            page_count=page_count,
            total_chars=len(markdown),
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/pdf-to-markdown", response_model=PdfToMarkdownResponse)
async def convert_pdf(request: PdfToMarkdownRequest):
    """Convert a PDF file to markdown."""
    try:
        input_path = VAULT_ROOT / request.input_path

        if request.output_path:
            output_path = VAULT_ROOT / request.output_path
        else:
            output_path = input_path.with_suffix('.md')

        opts = PdfConvertOptions(
            preserve_layout=request.options.get("preserve_layout", True),
            page_breaks=request.options.get("page_breaks", True),
        )

        import fitz
        doc = fitz.open(input_path)
        page_count = len(doc)
        doc.close()

        markdown, out_path = convert_pdf_file(input_path, output_path, opts)

        return PdfToMarkdownResponse(
            success=True,
            output_path=str(out_path.relative_to(VAULT_ROOT)),
            preview=markdown[:500] + ("..." if len(markdown) > 500 else ""),
            page_count=page_count,
            message=f"Converted {page_count} pages to markdown",
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# =============================================================================
# File content (for WebVaultFS)
# =============================================================================

@router.get("/file-content")
async def get_file_content(path: str):
    """Read raw text content of a vault file."""
    try:
        target = (VAULT_ROOT / path).resolve()
        target.relative_to(VAULT_ROOT.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid path")

    if not target.is_file():
        raise HTTPException(status_code=404, detail=f"File not found: {path}")

    size = target.stat().st_size
    # Obsidian Excalidraw markdown files can be very large (multi-MB), so
    # keep a practical safety limit instead of a strict 1 MB cap.
    max_size_bytes = 50 * 1024 * 1024
    if size > max_size_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds {max_size_bytes // (1024 * 1024)} MB limit",
        )

    try:
        content = target.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=415, detail="File is not a text file")

    return {"path": path, "content": content, "size_bytes": size}


# =============================================================================
# Raw Vault Filesystem (for WebVaultFS)
# =============================================================================

_VAULT_EXCLUDED = EXCLUDED_DIRS


def _resolve_vault_target(path: str) -> Path:
    target = (VAULT_ROOT / path).resolve() if path else VAULT_ROOT.resolve()
    try:
        target.relative_to(VAULT_ROOT.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid path")
    return target


@router.get("/vault/walk")
async def vault_walk(extensions: str = ".md"):
    """Walk entire vault, return all files with stat info."""
    import os, time as _time
    ext_set = {e.strip() for e in extensions.split(",") if e.strip()}
    root_str = str(VAULT_ROOT)
    files = []
    for dirpath, dirnames, filenames in os.walk(root_str):
        dirnames[:] = [d for d in dirnames if d not in _VAULT_EXCLUDED and not d.startswith(".")]
        for fname in filenames:
            if fname.startswith("."):
                continue
            ext = os.path.splitext(fname)[1].lower()
            if ext not in ext_set:
                continue
            full = os.path.join(dirpath, fname)
            try:
                st = os.stat(full)
            except OSError:
                continue
            rel = os.path.relpath(full, root_str)
            files.append({
                "path": rel,
                "size": st.st_size,
                "mtime": st.st_mtime,
                "birthtime": getattr(st, "st_birthtime", st.st_ctime),
            })
    return {"files": files, "count": len(files)}


@router.get("/vault/readdir")
async def vault_readdir(path: str = ""):
    """List immediate children of a vault directory."""
    import os
    target = _resolve_vault_target(path)
    if not target.is_dir():
        raise HTTPException(status_code=404, detail=f"Not a directory: {path}")
    entries = []
    for name in sorted(os.listdir(target)):
        if name.startswith(".") or name in _VAULT_EXCLUDED:
            continue
        full = os.path.join(str(target), name)
        is_dir = os.path.isdir(full)
        entries.append({"name": name, "isDirectory": is_dir})
    return {"entries": entries, "count": len(entries)}


@router.get("/vault/stat")
async def vault_stat(path: str):
    """Stat a single vault file."""
    import os
    target = _resolve_vault_target(path)
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Not found: {path}")
    st = os.stat(str(target))
    return {
        "path": path,
        "size": st.st_size,
        "mtime": st.st_mtime,
        "birthtime": getattr(st, "st_birthtime", st.st_ctime),
        "isDirectory": target.is_dir(),
    }


class VaultWriteRequest(BaseModel):
    path: str = Field(..., description="Relative path from vault root")
    content: str = Field(..., description="File content to write")


@router.post("/vault/write")
async def vault_write(request: VaultWriteRequest):
    """Write a file in the vault."""
    target = _resolve_vault_target(request.path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(request.content, encoding="utf-8")
    return {"success": True, "path": request.path}


@router.get("/vault/read-bytes")
async def vault_read_bytes(path: str):
    """Read a vault file as base64 bytes."""
    import base64

    target = _resolve_vault_target(path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail=f"Not found: {path}")
    data = target.read_bytes()
    return {
        "path": path,
        "data_base64": base64.b64encode(data).decode("ascii"),
        "size_bytes": len(data),
    }


class VaultWriteBytesRequest(BaseModel):
    path: str = Field(..., description="Relative path from vault root")
    data_base64: str = Field(..., description="Base64 encoded file bytes")


@router.post("/vault/write-bytes")
async def vault_write_bytes(request: VaultWriteBytesRequest):
    """Write base64 bytes to a vault file."""
    import base64

    target = _resolve_vault_target(request.path)
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        payload = base64.b64decode(request.data_base64, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 payload")
    target.write_bytes(payload)
    return {"success": True, "path": request.path, "size_bytes": len(payload)}


class VaultMkdirRequest(BaseModel):
    path: str = Field(..., description="Relative path from vault root")


@router.post("/vault/mkdir")
async def vault_mkdir(request: VaultMkdirRequest):
    """Create a directory in the vault."""
    target = _resolve_vault_target(request.path)
    target.mkdir(parents=True, exist_ok=True)
    return {"success": True, "path": request.path}


class VaultRenameRequest(BaseModel):
    from_path: str = Field(..., description="Current relative path from vault root")
    to_path: str = Field(..., description="Target relative path from vault root")


@router.post("/vault/rename")
async def vault_rename(request: VaultRenameRequest):
    """Rename or move a file/folder in the vault."""
    source = _resolve_vault_target(request.from_path)
    target = _resolve_vault_target(request.to_path)
    if not source.exists():
        raise HTTPException(status_code=404, detail=f"Not found: {request.from_path}")
    if target.exists():
        raise HTTPException(status_code=409, detail=f"Target already exists: {request.to_path}")
    target.parent.mkdir(parents=True, exist_ok=True)
    source.rename(target)
    return {"success": True, "from_path": request.from_path, "to_path": request.to_path}


class VaultDeleteRequest(BaseModel):
    path: str = Field(..., description="Relative path from vault root")
    recursive: bool = Field(default=True, description="Whether recursive deletion is allowed for directories")


@router.post("/vault/delete")
async def vault_delete(request: VaultDeleteRequest):
    """Delete a file/folder in the vault."""
    import shutil

    target = _resolve_vault_target(request.path)
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Not found: {request.path}")
    if target.is_dir():
        if not request.recursive:
            raise HTTPException(status_code=400, detail="Directory deletion requires recursive=true")
        shutil.rmtree(target)
    else:
        target.unlink()
    return {"success": True, "path": request.path}


class VaultCopyRequest(BaseModel):
    from_path: str = Field(..., description="Source relative path from vault root")
    to_path: str = Field(..., description="Target relative path from vault root")


@router.post("/vault/copy")
async def vault_copy(request: VaultCopyRequest):
    """Copy a file/folder in the vault."""
    import shutil

    source = _resolve_vault_target(request.from_path)
    target = _resolve_vault_target(request.to_path)
    if not source.exists():
        raise HTTPException(status_code=404, detail=f"Not found: {request.from_path}")
    if target.exists():
        raise HTTPException(status_code=409, detail=f"Target already exists: {request.to_path}")
    target.parent.mkdir(parents=True, exist_ok=True)
    if source.is_dir():
        shutil.copytree(source, target)
    else:
        shutil.copy2(source, target)
    return {"success": True, "from_path": request.from_path, "to_path": request.to_path}
