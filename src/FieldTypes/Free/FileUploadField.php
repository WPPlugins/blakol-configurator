<?php
/**
 * The image upload field type, plus the upload storage other upload field
 * types share.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use Blakol\Configurator\FieldTypes\UploadFieldType;
use Blakol\Configurator\Helpers\Filesystem;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class FileUploadField extends AbstractFieldType implements UploadFieldType {
	public static function max_bytes(): int {
		$bytes = (int) wp_max_upload_size();
		return $bytes > 0 ? $bytes : 0;
	}
	public const ALLOWED_EXT = [ 'jpg', 'jpeg', 'png', 'gif', 'webp' ];
	public const ALLOWED_MIME = [ 'image/jpeg', 'image/png', 'image/gif', 'image/webp' ];
	public function type(): string {
		return 'file';
	}
	public function label(): string {
		return __( 'File upload (image)', 'blakol-configurator' );
	}
	public function category(): string {
		return 'specialized';
	}
	public function default_config(): array {
		return [];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$accept = '.' . implode( ',.', self::ALLOWED_EXT ) . ',image/*';
		$attrs  = [
			'type'   => 'file',
			'name'   => 'blakol_cfw_file_' . $field->field_key(),
			'id'     => 'blakol-cfw-field-' . $field->field_key(),
			'accept' => $accept,
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		$attr_html = '';
		foreach ( $attrs as $name => $attr_value ) {
			$attr_html .= sprintf( ' %s="%s"', esc_attr( $name ), esc_attr( $attr_value ) );
		}
		$hidden = sprintf(
			'<input type="hidden" name="blakol_cfw_field[%s]" value="%s" />',
			esc_attr( $field->field_key() ),
			esc_attr( null === $value ? '' : (string) $value )
		);
		return sprintf( '<input%s />%s', $attr_html, $hidden );
	}
	public function sanitize( $value, Field $field ) {
		unset( $field );
		if ( ! is_string( $value ) || '' === $value ) {
			return '';
		}
		return esc_url_raw( $value );
	}
	public function cart_display( $value, Field $field ): string {
		unset( $field );
		return self::display_name( $value );
	}
	public function order_files( $value, Field $field ): array {
		unset( $field );
		return self::linkable_files( [ $value ] );
	}
	public static function linkable_files( array $urls ): array {
		$files = [];
		$seen  = [];
		foreach ( $urls as $url ) {
			if ( ! is_string( $url ) ) {
				continue;
			}
			$url = esc_url_raw( trim( $url ) );
			if ( '' === $url || isset( $seen[ $url ] ) || '' === self::stored_file_path( $url ) ) {
				continue;
			}
			$name = self::display_name( $url );
			if ( '' === $name ) {
				continue;
			}
			$seen[ $url ] = true;
			$files[]      = [
				'url'  => $url,
				'name' => $name,
			];
		}
		return $files;
	}
	public static function validate_upload( array $file ) {
		$error = isset( $file['error'] ) ? (int) $file['error'] : UPLOAD_ERR_NO_FILE;
		if ( UPLOAD_ERR_OK !== $error ) {
			return new WP_Error(
				'blakol_cfw_file_upload_error',
				__( 'The file failed to upload. Please try again.', 'blakol-configurator' )
			);
		}
		$tmp = isset( $file['tmp_name'] ) ? (string) $file['tmp_name'] : '';
		if ( '' === $tmp || ! is_readable( $tmp ) ) {
			return new WP_Error(
				'blakol_cfw_file_unreadable',
				__( 'The uploaded file could not be read.', 'blakol-configurator' )
			);
		}
		$size = (int) filesize( $tmp );
		$max  = self::max_bytes();
		if ( $size <= 0 || ( $max > 0 && $size > $max ) ) {
			return new WP_Error(
				'blakol_cfw_file_too_large',
				sprintf(
					/* translators: %s: human-readable max size */
					__( 'The image must be %s or smaller.', 'blakol-configurator' ),
					size_format( $max )
				)
			);
		}
		$name = isset( $file['name'] ) ? (string) $file['name'] : '';
		$ext  = strtolower( (string) pathinfo( $name, PATHINFO_EXTENSION ) );
		if ( ! in_array( $ext, self::ALLOWED_EXT, true ) ) {
			return new WP_Error(
				'blakol_cfw_file_bad_extension',
				__( 'Only JPG, PNG, GIF, or WebP images are allowed.', 'blakol-configurator' )
			);
		}
		$finfo     = finfo_open( FILEINFO_MIME_TYPE );
		$real_mime = false !== $finfo ? (string) finfo_file( $finfo, $tmp ) : '';
		if ( false !== $finfo ) {
			finfo_close( $finfo );
		}
		if ( ! in_array( $real_mime, self::ALLOWED_MIME, true ) ) {
			return new WP_Error(
				'blakol_cfw_file_bad_mime',
				__( 'The file is not a valid image.', 'blakol-configurator' )
			);
		}
		$image_info = @getimagesize( $tmp ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- a non-image must not warn; we treat the false return as a rejection.
		if (
			false === $image_info
			|| ! in_array( (string) $image_info['mime'], self::ALLOWED_MIME, true )
		) {
			return new WP_Error(
				'blakol_cfw_file_not_image',
				__( 'The file is not a valid image.', 'blakol-configurator' )
			);
		}
		$checked = wp_check_filetype_and_ext( $tmp, $name );
		if ( empty( $checked['ext'] ) || empty( $checked['type'] )
			|| ! in_array( (string) $checked['type'], self::ALLOWED_MIME, true ) ) {
			return new WP_Error(
				'blakol_cfw_file_type_mismatch',
				__( 'The file type does not match its contents.', 'blakol-configurator' )
			);
		}
		return true;
	}
	public static function handle_upload( array $file, ?int $user_id = null, bool $trust_tmp = false, string $subfolder = '' ) {
		$valid = self::validate_upload( $file );
		if ( $valid instanceof WP_Error ) {
			return $valid;
		}
		$tmp = (string) $file['tmp_name'];
		if ( ! $trust_tmp && ! is_uploaded_file( $tmp ) ) {
			return new WP_Error(
				'blakol_cfw_file_not_uploaded',
				__( 'The file was not received as a valid upload.', 'blakol-configurator' )
			);
		}
		$dir = self::prepare_target_dir( $user_id, $subfolder );
		if ( $dir instanceof WP_Error ) {
			return $dir;
		}
		$filename = self::storage_filename( (string) $file['name'] );
		$target   = $dir['path'] . $filename;
		if ( ! self::store_file( $file, $dir, $filename, $trust_tmp ) ) {
			return new WP_Error(
				'blakol_cfw_file_store_failed',
				__( 'The image could not be saved. Please try again.', 'blakol-configurator' )
			);
		}
		return [
			'url'  => $dir['url'] . $filename,
			'path' => $target,
			'name' => self::display_name( $filename ),
		];
	}
	public static function store_file( array $file, array $dir, string $filename, bool $sideload = false ): bool {
		if ( ! function_exists( 'wp_handle_upload' ) ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
		}
		$path            = untrailingslashit( $dir['path'] );
		$url             = untrailingslashit( $dir['url'] );
		$into_our_folder = static function ( $uploads ) use ( $path, $url ) {
			if ( ! is_array( $uploads ) ) {
				return $uploads;
			}
			$base              = isset( $uploads['basedir'] ) ? untrailingslashit( (string) $uploads['basedir'] ) : '';
			$uploads['path']   = $path;
			$uploads['url']    = $url;
			$uploads['subdir'] = ( '' !== $base && 0 === strpos( $path, $base ) ) ? substr( $path, strlen( $base ) ) : '';
			return $uploads;
		};
		$overrides       = [
			'test_form'                => false,
			'test_type'                => false,
			'unique_filename_callback' => static function () use ( $filename ): string {
				return $filename;
			},
		];
		$source = '';
		if ( $sideload ) {
			$source = (string) wp_tempnam( $filename );
			if ( '' === $source || ! Filesystem::direct()->copy( (string) $file['tmp_name'], $source, true ) ) {
				return false;
			}
			$file['tmp_name'] = $source;
		}
		add_filter( 'upload_dir', $into_our_folder, PHP_INT_MAX );
		try {
			$result = $sideload
				? wp_handle_sideload( $file, $overrides )
				: wp_handle_upload( $file, $overrides );
		} finally {
			remove_filter( 'upload_dir', $into_our_folder, PHP_INT_MAX );
			if ( '' !== $source && file_exists( $source ) ) {
				wp_delete_file( $source );
			}
		}
		return is_array( $result )
			&& empty( $result['error'] )
			&& isset( $result['file'] )
			&& wp_normalize_path( (string) $result['file'] ) === wp_normalize_path( $path . '/' . $filename );
	}
	private const NAME_SLUG_MAX = 60;
	public static function storage_filename( string $original ): string {
		$ext  = strtolower( (string) pathinfo( $original, PATHINFO_EXTENSION ) );
		$slug = sanitize_file_name( (string) pathinfo( $original, PATHINFO_FILENAME ) );
		$slug = trim( substr( $slug, 0, self::NAME_SLUG_MAX ), '-_.' );
		return wp_generate_uuid4() . ( '' !== $slug ? '-' . $slug : '' ) . '.' . $ext;
	}
	public static function display_name( $value ): string {
		$base = wp_basename( (string) $value );
		if ( '' === $base ) {
			return '';
		}
		return (string) preg_replace(
			'/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i',
			'',
			$base
		);
	}
	public static function sanitize_subfolder( string $raw ): string {
		$raw      = str_replace( '\\', '/', $raw );
		$segments = array();
		foreach ( explode( '/', $raw ) as $seg ) {
			$seg = sanitize_file_name( trim( $seg ) );
			if ( '' === $seg || '.' === $seg || '..' === $seg ) {
				continue;
			}
			$segments[] = $seg;
		}
		return implode( '/', $segments );
	}
	public function upload_limit( Field $field ): int {
		unset( $field );
		return 1;
	}
	public function upload_total_bytes( Field $field ): int {
		unset( $field );
		return 0;
	}
	public function check_upload( array $file, Field $field ) {
		unset( $field );
		return self::validate_upload( $file );
	}
	public function store_upload( array $file, Field $field, ?int $user_id, string $subfolder ) {
		unset( $field );
		return self::handle_upload( $file, $user_id, false, $subfolder );
	}
	public static function stored_files_bytes( array $urls ): int {
		$total = 0;
		foreach ( $urls as $url ) {
			$path = is_string( $url ) ? self::stored_file_path( $url ) : '';
			if ( '' !== $path ) {
				$total += (int) filesize( $path );
			}
		}
		return $total;
	}
	public static function stored_file_path( string $url ): string {
		$uploads = wp_upload_dir();
		if ( ! empty( $uploads['error'] ) || empty( $uploads['basedir'] ) || empty( $uploads['baseurl'] ) ) {
			return '';
		}
		$base_url = trailingslashit( $uploads['baseurl'] ) . 'blakol-configurator/';
		if ( 0 !== strpos( $url, $base_url ) ) {
			return '';
		}
		$base_dir = realpath( trailingslashit( $uploads['basedir'] ) . 'blakol-configurator' );
		if ( false === $base_dir ) {
			return '';
		}
		$base_dir = trailingslashit( str_replace( '\\', '/', $base_dir ) );
		$path = realpath( $base_dir . rawurldecode( substr( $url, strlen( $base_url ) ) ) );
		if ( false === $path ) {
			return '';
		}
		$path = str_replace( '\\', '/', $path );
		if ( 0 !== strpos( $path, $base_dir ) || ! is_file( $path ) ) {
			return '';
		}
		return $path;
	}
	public const USER_DIR_META = 'blakol_cfw_upload_dir';
	public const GUEST_DIR_OPTION = 'blakol_cfw_guest_upload_dir';
	private static function dir_name( int $user_id, bool $create ): string {
		$read = static function () use ( $user_id ): string {
			$name = $user_id > 0
				? get_user_meta( $user_id, self::USER_DIR_META, true )
				: get_option( self::GUEST_DIR_OPTION, '' );
			$name = is_string( $name ) ? $name : '';
			return 1 === preg_match( '/^[a-z0-9]{16}$/', $name ) ? $name : '';
		};
		$name = $read();
		if ( '' !== $name || ! $create ) {
			return $name;
		}
		$name = strtolower( wp_generate_password( 16, false, false ) );
		if ( $user_id > 0 ) {
			add_user_meta( $user_id, self::USER_DIR_META, $name, true );
		} else {
			add_option( self::GUEST_DIR_OPTION, $name, '', false );
		}
		$kept = $read();
		return '' !== $kept ? $kept : $name;
	}
	public static function user_upload_dirs( int $user_id ): array {
		$name    = $user_id > 0 ? self::dir_name( $user_id, false ) : '';
		$uploads = wp_upload_dir();
		if ( '' === $name || ! empty( $uploads['error'] ) || empty( $uploads['basedir'] ) ) {
			return array();
		}
		$base = trailingslashit( $uploads['basedir'] ) . 'blakol-configurator';
		if ( ! is_dir( $base ) ) {
			return array();
		}
		$found = array();
		$walk  = new \RecursiveIteratorIterator(
			new \RecursiveDirectoryIterator( $base, \FilesystemIterator::SKIP_DOTS ),
			\RecursiveIteratorIterator::SELF_FIRST
		);
		foreach ( $walk as $item ) {
			if ( $item instanceof \SplFileInfo && $item->isDir() && $name === $item->getFilename() ) {
				$found[] = trailingslashit( wp_normalize_path( $item->getPathname() ) );
			}
		}
		return $found;
	}
	public static function prepare_target_dir( ?int $user_id = null, string $subfolder = '' ) {
		$uid  = null === $user_id ? get_current_user_id() : $user_id;
		$hash = self::dir_name( max( 0, (int) $uid ), true );
		$uploads = wp_upload_dir();
		if ( ! empty( $uploads['error'] ) ) {
			return new WP_Error(
				'blakol_cfw_uploads_unavailable',
				__( 'The uploads directory is not writable.', 'blakol-configurator' )
			);
		}
		$sub  = self::sanitize_subfolder( $subfolder );
		$rel  = 'blakol-configurator/' . ( '' !== $sub ? $sub . '/' : '' ) . $hash . '/';
		$path = trailingslashit( $uploads['basedir'] ) . $rel;
		$url  = trailingslashit( $uploads['baseurl'] ) . $rel;
		if ( ! wp_mkdir_p( $path ) ) {
			return new WP_Error(
				'blakol_cfw_dir_create_failed',
				__( 'Could not create the upload directory.', 'blakol-configurator' )
			);
		}
		$base = trailingslashit( $uploads['basedir'] ) . 'blakol-configurator/';
		self::harden_dir( $base );
		if ( '' !== $sub ) {
			$cumulative = $base;
			foreach ( explode( '/', $sub ) as $seg ) {
				$cumulative .= $seg . '/';
				self::harden_dir( $cumulative );
			}
		}
		self::harden_dir( $path );
		return [
			'path' => $path,
			'url'  => $url,
		];
	}
	public static function probe_writable( string $subfolder ): array {
		$sub     = self::sanitize_subfolder( $subfolder );
		$rel     = 'blakol-configurator/' . ( '' !== $sub ? $sub . '/' : '' );
		$display = 'wp-content/uploads/' . $rel;
		$uploads = wp_upload_dir();
		if ( ! empty( $uploads['error'] ) || empty( $uploads['basedir'] ) ) {
			return array(
				'writable' => false,
				'path'     => $display,
				'message'  => __( 'The WordPress uploads directory is unavailable.', 'blakol-configurator' ),
			);
		}
		$base = trailingslashit( $uploads['basedir'] ) . 'blakol-configurator/';
		$path = trailingslashit( $uploads['basedir'] ) . $rel;
		if ( ! wp_mkdir_p( $path ) ) {
			return array(
				'writable' => false,
				'path'     => $display,
				/* translators: %s: display path of the target folder. */
				'message'  => sprintf( __( 'The folder %s could not be created — check the uploads directory permissions.', 'blakol-configurator' ), $display ),
			);
		}
		self::harden_dir( $base );
		if ( '' !== $sub ) {
			$cumulative = $base;
			foreach ( explode( '/', $sub ) as $seg ) {
				$cumulative .= $seg . '/';
				self::harden_dir( $cumulative );
			}
		}
		$probe = $path . 'blakol-cfw-writecheck-' . wp_generate_uuid4() . '.tmp';
		if ( ! Filesystem::direct()->put_contents( $probe, 'ok', Filesystem::file_mode() ) ) {
			return array(
				'writable' => false,
				'path'     => $display,
				/* translators: %s: display path of the target folder. */
				'message'  => sprintf( __( 'The folder %s exists but is not writable.', 'blakol-configurator' ), $display ),
			);
		}
		wp_delete_file( $probe );
		return array(
			'writable' => true,
			'path'     => $display,
			/* translators: %s: display path of the target folder. */
			'message'  => sprintf( __( 'The folder %s is writable — uploads will be stored there.', 'blakol-configurator' ), $display ),
		);
	}
	private static function harden_dir( string $dir ): void {
		$fs    = Filesystem::direct();
		$index = $dir . 'index.html';
		if ( ! $fs->exists( $index ) ) {
			$fs->put_contents( $index, '', Filesystem::file_mode() );
		}
		$htaccess = $dir . '.htaccess';
		if ( ! $fs->exists( $htaccess ) ) {
			$fs->put_contents( $htaccess, "Options -Indexes\n", Filesystem::file_mode() );
		}
	}
}
