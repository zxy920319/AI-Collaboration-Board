package executioncontext

import (
	"bytes"
	"encoding/json"
	"slices"
	"strconv"
)

// Canonical context JSON sorts object keys by code point, preserves array order,
// and uses the legacy safe-integer and string-escaping rules.
func canonicalJSON(content Content) ([]byte, error) {
	raw, err := json.Marshal(content)
	if err != nil {
		return nil, ErrInvalid
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var value any
	if err := decoder.Decode(&value); err != nil {
		return nil, ErrInvalid
	}
	return appendCanonical(nil, value)
}

func appendCanonical(dst []byte, value any) ([]byte, error) {
	switch item := value.(type) {
	case nil:
		return append(dst, "null"...), nil
	case bool:
		return strconv.AppendBool(dst, item), nil
	case string:
		return appendJSONString(dst, item), nil
	case json.Number:
		number, err := item.Int64()
		if err != nil || number < -(1<<53-1) || number > 1<<53-1 {
			return nil, ErrInvalid
		}
		return strconv.AppendInt(dst, number, 10), nil
	case []any:
		dst = append(dst, '[')
		for index, element := range item {
			if index != 0 {
				dst = append(dst, ',')
			}
			var err error
			dst, err = appendCanonical(dst, element)
			if err != nil {
				return nil, err
			}
		}
		return append(dst, ']'), nil
	case map[string]any:
		keys := make([]string, 0, len(item))
		for key := range item {
			keys = append(keys, key)
		}
		slices.Sort(keys)
		dst = append(dst, '{')
		for index, key := range keys {
			if index != 0 {
				dst = append(dst, ',')
			}
			dst = append(appendJSONString(dst, key), ':')
			var err error
			dst, err = appendCanonical(dst, item[key])
			if err != nil {
				return nil, err
			}
		}
		return append(dst, '}'), nil
	default:
		return nil, ErrInvalid
	}
}

func appendJSONString(dst []byte, value string) []byte {
	const hex = "0123456789abcdef"
	dst = append(dst, '"')
	for i := 0; i < len(value); i++ {
		b := value[i]
		switch b {
		case '"', '\\':
			dst = append(dst, '\\', b)
		case '\b':
			dst = append(dst, '\\', 'b')
		case '\t':
			dst = append(dst, '\\', 't')
		case '\n':
			dst = append(dst, '\\', 'n')
		case '\f':
			dst = append(dst, '\\', 'f')
		case '\r':
			dst = append(dst, '\\', 'r')
		default:
			if b < 0x20 {
				dst = append(dst, '\\', 'u', '0', '0', hex[b>>4], hex[b&0xf])
			} else {
				dst = append(dst, b)
			}
		}
	}
	return append(dst, '"')
}
