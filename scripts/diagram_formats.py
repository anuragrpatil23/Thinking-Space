#!/usr/bin/env python3
"""Checks a model-drawing file against the one description of the diagram file formats.

The description is docs/contracts/diagram-formats.schema.json in the Thinking Space repo
(docs/contracts/DIAGRAM-FORMATS.md says how it is kept). Thinking Space's parsers and this
script check against that one file. A repo that writes the files (Learn-AI) keeps a copy of
the description and of this script, written only by `copy`, never by hand, and `copy --check`
fails when a copy differs from the source.

    diagram_formats.py kinds                             the file kinds, and which files they are
    diagram_formats.py validate <kind> <file> [...]      exit 1 and say why if a file does not match
    diagram_formats.py folder <folder> [...]             the same for every file of a model, run or method folder
    diagram_formats.py enum <name>                       one fixed list (op_kind, part_kind, mark_rule, piece_kind)
    diagram_formats.py copy <folder> [--check]           write the copies into <folder>; --check changes nothing

As a module: validate(kind, doc) returns a list of (where, what) and enumeration(name) a list.
Needs only the standard library, and PyYAML for the .yaml kinds. It reads the small part of
JSON Schema the description uses (KEYWORDS); the description is refused if it uses anything else,
so this script and Thinking Space's own checker (frontend/tests/helpers/diagramFormatsBlock.ts)
cannot quietly disagree about what a keyword means.
"""
import datetime
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
NAME = "diagram-formats.schema.json"
# beside this script in a copy; in docs/contracts/ in the Thinking Space repo itself
DESCRIPTION = next((p for p in (HERE / NAME, HERE.parent / "docs" / "contracts" / NAME) if p.is_file()), HERE / NAME)

KEYWORDS = {"$ref", "type", "enum", "const", "required", "properties", "additionalProperties", "items", "minItems",
            "maxItems", "minimum", "minLength", "anyOf", "allOf", "if", "then"}
NOTES = {"description", "title", "$comment"}  # words for people; they check nothing


def load_description(path=None):
    return json.loads(pathlib.Path(path or DESCRIPTION).read_text(encoding="utf-8"))


def _type_of(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "boolean"
    if isinstance(v, int):
        return "integer"
    if isinstance(v, float):
        return "integer" if v.is_integer() else "number"
    if isinstance(v, str):
        return "string"
    if isinstance(v, list):
        return "array"
    if isinstance(v, dict):
        return "object"
    return type(v).__name__


def _is(v, t):
    got = _type_of(v)
    return got == t or (t == "number" and got == "integer")


def _show(v):
    text = json.dumps(v, ensure_ascii=False, default=str, separators=(",", ":"))
    return text if len(text) <= 60 else text[:57] + "..."


def _check(doc, schema, root, at, out, limit):
    if len(out) >= limit:
        return
    if "$ref" in schema:
        _check(doc, root["definitions"][schema["$ref"].rsplit("/", 1)[1]], root, at, out, limit)
    if "type" in schema:
        types = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not any(_is(doc, t) for t in types):
            out.append((at, f"is {_show(doc)}, and has to be {' or '.join(types)}"))
            return
    if "const" in schema and (doc != schema["const"] or _type_of(doc) != _type_of(schema["const"])):
        out.append((at, f"is {_show(doc)}, and has to be {_show(schema['const'])}"))
    if "enum" in schema and not any(doc == e and _type_of(doc) == _type_of(e) for e in schema["enum"]):
        out.append((at, f"is {_show(doc)}, which is not one of {', '.join(str(e) for e in schema['enum'])}"))
    if isinstance(doc, (int, float)) and not isinstance(doc, bool) and "minimum" in schema and doc < schema["minimum"]:
        out.append((at, f"is {_show(doc)}, and has to be {schema['minimum']} or more"))
    if isinstance(doc, str) and len(doc) < schema.get("minLength", 0):
        out.append((at, "is empty"))
    if isinstance(doc, dict):
        for name in schema.get("required", []):
            if name not in doc:
                out.append((at, f"has no {name}"))
        props = schema.get("properties", {})
        extra = schema.get("additionalProperties", True)
        for name, value in doc.items():
            here = f"{at}.{name}" if at else str(name)
            if name in props:
                _check(value, props[name], root, here, out, limit)
            elif extra is False:
                out.append((at, f'has the field "{name}", which the description does not have'))
            elif isinstance(extra, dict):
                _check(value, extra, root, here, out, limit)
    if isinstance(doc, list):
        if len(doc) < schema.get("minItems", 0):
            out.append((at, f"has {len(doc)} entries, and needs {schema['minItems']} or more"))
        if "maxItems" in schema and len(doc) > schema["maxItems"]:
            out.append((at, f"has {len(doc)} entries, and may have {schema['maxItems']} at most"))
        items = schema.get("items")
        if isinstance(items, dict):
            for i, value in enumerate(doc):
                if len(out) >= limit:
                    break
                _check(value, items, root, f"{at}[{i}]", out, limit)
        elif isinstance(items, list):
            for i, (value, item) in enumerate(zip(doc, items)):
                _check(value, item, root, f"{at}[{i}]", out, limit)
    for part in schema.get("allOf", []):
        _check(doc, part, root, at, out, limit)
    if "anyOf" in schema:
        tries = []
        for part in schema["anyOf"]:
            found = []
            _check(doc, part, root, at, found, limit)
            if not found:
                break
            tries.append(found)
        else:
            # the form that came closest says most about what is wrong: one of the right type, then the fewest problems
            wrong_type = lambda found: found[0][0] == at and ", and has to be " in found[0][1]
            out.extend(min(tries, key=lambda found: (wrong_type(found), len(found)))[:3])
    if "if" in schema:
        found = []
        _check(doc, schema["if"], root, at, found, 1)
        if not found and "then" in schema:
            _check(doc, schema["then"], root, at, out, limit)


def plain(doc):
    """A YAML or JSON document as plain JSON values: a date becomes its text, a mapping's keys become text."""
    if isinstance(doc, dict):
        return {str(k): plain(v) for k, v in doc.items()}
    if isinstance(doc, (list, tuple)):
        return [plain(v) for v in doc]
    if isinstance(doc, (datetime.date, datetime.datetime)):
        return doc.isoformat()
    return doc


def validate(kind, doc, description=None, limit=20):
    """Every way `doc` does not match the description of `kind`, as (where, what); empty when it matches."""
    root = description or load_description()
    if kind not in root["kinds"]:
        raise ValueError(f"{kind} is not a file kind of the description ({', '.join(root['kinds'])})")
    out = []
    _check(plain(doc), {"$ref": f"#/definitions/{kind}"}, root, "", out, limit)
    return [(where or "file", what) for where, what in out]


def enumeration(name, description=None):
    """One of the description's fixed lists, such as op_kind."""
    return list((description or load_description())["definitions"][name]["enum"])


def unknown_keywords(description=None):
    """Keywords in the description that this script does not read; has to be empty."""
    root = description or load_description()
    found = set()

    def walk(schema):
        if not isinstance(schema, dict):
            return
        for key, value in schema.items():
            if key in ("properties",):
                for sub in value.values():
                    walk(sub)
            elif key in ("items", "additionalProperties", "if", "then"):
                for sub in (value if isinstance(value, list) else [value]):
                    walk(sub)
            elif key in ("anyOf", "allOf"):
                for sub in value:
                    walk(sub)
            elif key not in KEYWORDS and key not in NOTES:
                found.add(key)

    for schema in root["definitions"].values():
        walk(schema)
    return sorted(found)


def kind_of(path, method_folder=False, description=None):
    """The kind of a file, from its path inside its model, run or method folder; None for a file that is no format (a picture, a .f16)."""
    import re
    for kind, about in (description or load_description())["kinds"].items():
        if re.search(about["path"], path):
            return "method_values" if method_folder and kind == "values" else kind
    return None


def validate_folder(folder, description=None):
    """Every file of a folder against its kind: (files checked, [(path, where, what)])."""
    root = description or load_description()
    folder = pathlib.Path(folder)
    paths = sorted(p.relative_to(folder).as_posix() for p in folder.rglob("*") if p.is_file())
    # a run's folder may hold a method file too: it is drawn from the run's own files, so its values stay a model's values
    method = any(p.endswith(".method.yaml") and "/" not in p for p in paths) and "run.yaml" not in paths
    checked, problems = 0, []
    for path in paths:
        kind = kind_of(path, method, root)
        if kind is None:
            continue
        checked += 1
        problems += [(path, where, what) for where, what in validate(kind, read_file(folder / path), root)]
    return checked, problems


def read_file(path):
    path = pathlib.Path(path)
    text = path.read_text(encoding="utf-8")
    if path.suffix in (".yaml", ".yml"):
        import yaml
        return yaml.safe_load(text)
    return json.loads(text)


def copy(folder, check):
    """Writes this script and the description into `folder`, or with check says which copy differs."""
    folder = pathlib.Path(folder)
    stale = []
    for source in (DESCRIPTION, pathlib.Path(__file__).resolve()):
        target = folder / source.name
        if target.resolve() == source:
            continue
        if not target.is_file() or target.read_bytes() != source.read_bytes():
            stale.append(target)
            if not check:
                target.write_bytes(source.read_bytes())
    for target in stale:
        print(f"{'differs from' if check else 'copied from'} {DESCRIPTION.parent if target.name == NAME else HERE}: {target}")
    if not stale:
        print(f"the copies in {folder} are the same as the source")
    return 1 if check and stale else 0


def main(argv):
    if len(argv) >= 1 and argv[0] == "kinds":
        for kind, about in load_description()["kinds"].items():
            print(f"{kind:20} {about['file']:44} written by {about['written_by']}")
        return 0
    if len(argv) == 2 and argv[0] == "enum":
        print("\n".join(enumeration(argv[1])))
        return 0
    if len(argv) >= 3 and argv[0] == "validate":
        root, bad = load_description(), 0
        for path in argv[2:]:
            problems = validate(argv[1], read_file(path), root)
            bad += bool(problems)
            for where, what in problems:
                print(f"{path}: {where} {what}")
        print(f"{len(argv) - 2 - bad} of {len(argv) - 2} files match the description of {argv[1]}")
        return 1 if bad else 0
    if len(argv) >= 2 and argv[0] == "folder":
        bad = 0
        for folder in argv[1:]:
            checked, problems = validate_folder(folder)
            bad += bool(problems)
            for path, where, what in problems:
                print(f"{folder}/{path}: {where} {what}")
            print(f"{folder}: {checked} files checked, {len({p[0] for p in problems})} do not match the description")
        return 1 if bad else 0
    if len(argv) in (2, 3) and argv[0] == "copy" and (len(argv) == 2 or argv[2] == "--check"):
        return copy(argv[1], len(argv) == 3)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
