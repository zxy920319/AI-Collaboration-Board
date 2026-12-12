package recovery

import (
	"bytes"
	"encoding/json"
	"io"
	"strconv"
	"unicode/utf8"

	"github.com/zxy920319/witchup/internal/core/canonical"
)

// Do not let encoding/json silently replace malformed strings or collapse
// duplicate keys before validating an integrity hash.
func parse(raw []byte) (any, error) {
	if !utf8.Valid(raw) || !json.Valid(raw) {
		return nil, ErrInvalid
	}
	for i := 0; i < len(raw); i++ {
		if raw[i] != '\\' {
			continue
		}
		i++
		if raw[i] != 'u' {
			continue
		}
		n, _ := strconv.ParseUint(string(raw[i+1:i+5]), 16, 16)
		i += 4
		if n < 0xd800 || n > 0xdfff {
			continue
		}
		if n >= 0xdc00 || i+7 > len(raw) || string(raw[i+1:i+3]) != "\\u" {
			return nil, ErrInvalid
		}
		low, _ := strconv.ParseUint(string(raw[i+3:i+7]), 16, 16)
		if low < 0xdc00 || low > 0xdfff {
			return nil, ErrInvalid
		}
		i += 6
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	value, err := readValue(dec, 0)
	if _, end := dec.Token(); err != nil || end != io.EOF {
		return nil, ErrInvalid
	}
	return value, nil
}
func readValue(d *json.Decoder, depth int) (any, error) {
	if depth > 128 {
		return nil, ErrInvalid
	}
	tok, err := d.Token()
	if err != nil {
		return nil, ErrInvalid
	}
	switch tok {
	case json.Delim('{'):
		obj := map[string]any{}
		for d.More() {
			k, err := d.Token()
			key, ok := k.(string)
			if err != nil || !ok {
				return nil, ErrInvalid
			}
			if _, exists := obj[key]; exists {
				return nil, ErrInvalid
			}
			v, err := readValue(d, depth+1)
			if err != nil {
				return nil, err
			}
			obj[key] = v
		}
		_, err = d.Token()
		return obj, err
	case json.Delim('['):
		var items []any
		for d.More() {
			v, err := readValue(d, depth+1)
			if err != nil {
				return nil, err
			}
			items = append(items, v)
		}
		_, err = d.Token()
		return items, err
	default:
		return tok, nil
	}
}

func hashValue(v any) (string, error) {
	b, err := canonical.Encode(v)
	if err != nil {
		return "", ErrInvalid
	}
	return digest(b), nil
}
func object(v any, keys ...string) map[string]any {
	m, ok := v.(map[string]any)
	if !ok || len(m) != len(keys) {
		return nil
	}
	for _, k := range keys {
		if _, ok := m[k]; !ok {
			return nil
		}
	}
	return m
}
func integer(v any) int {
	n, ok := v.(json.Number)
	if !ok {
		return -1
	}
	i, err := canonical.SafeInteger(n)
	if err != nil || int64(int(i)) != i {
		return -1
	}
	return int(i)
}
func str(v any) string { s, _ := v.(string); return s }
