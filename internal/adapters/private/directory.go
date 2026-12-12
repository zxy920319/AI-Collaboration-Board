package private

import (
	"errors"
	"io/fs"
	"os"
)

// Inspect binds metadata checks to a trusted, already opened directory grant.
// No file contents or absolute paths are returned to a caller.
func Inspect(root *os.Root) func(string) (bool, error) {
	return func(path string) (bool, error) {
		info, err := root.Stat(path)
		if errors.Is(err, fs.ErrNotExist) {
			return false, nil
		}
		if err != nil {
			return false, err
		}
		if !info.Mode().IsRegular() {
			return false, fs.ErrPermission
		}
		return true, nil
	}
}
