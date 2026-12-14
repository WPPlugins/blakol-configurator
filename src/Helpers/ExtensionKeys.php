<?php
/**
 * The FORM settings and field config keys that only an extension writes.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Helpers;
defined( 'ABSPATH' ) || exit;
final class ExtensionKeys {
	public const SETTINGS           = 'settings';
	public const CONFIG             = 'config';
	public const CONFIG_OPTION      = 'config_option';
	public const PAGE_CONFIG        = 'page_config';
	public const PAGE_CONFIG_OPTION = 'page_config_option';
	public static function of( string $group ): array {
		$keys = apply_filters( 'blakol_cfw_extension_keys', array(), $group );
		return is_array( $keys ) ? array_values( array_map( 'strval', $keys ) ) : array();
	}
}
