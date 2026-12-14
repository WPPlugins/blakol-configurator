<?php
/**
 * Reads and writes the `blakol_cfw_settings` option, sanitizing each key
 * as {@see SettingsKeys} defines.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Settings;
defined( 'ABSPATH' ) || exit;
final class SettingsRepository {
	public const OPTION_KEY = 'blakol_cfw_settings';
	private ?array $cached = null;
	public function raw(): array {
		if ( null === $this->cached ) {
			$value        = get_option( self::OPTION_KEY, array() );
			$this->cached = is_array( $value ) ? $value : array();
		}
		return $this->cached;
	}
	public function resolved(): array {
		$shape  = SettingsKeys::shipped_shape();
		$stored = $this->raw();
		if ( ! empty( $stored ) ) {
			$shape = array_replace_recursive( $shape, $stored );
		}
		return $shape;
	}
	public function get( string $id ) {
		$catalogue = SettingsKeys::all();
		if ( ! isset( $catalogue[ $id ] ) ) {
			return null;
		}
		$entry    = $catalogue[ $id ];
		$resolved = $this->resolved();
		return SettingsKeys::get_path( $resolved, (string) $entry['path'], $entry['default'] );
	}
	public function update( array $input ): array {
		$catalogue = SettingsKeys::all();
		$stored    = $this->raw();
		$written   = array();
		$rejected  = array();
		foreach ( $input as $id => $raw_value ) {
			$id = (string) $id;
			if ( ! isset( $catalogue[ $id ] ) ) {
				$rejected[] = $id;
				continue;
			}
			$entry     = $catalogue[ $id ];
			$sanitised = is_callable( $entry['sanitiser'] )
				? call_user_func( $entry['sanitiser'], $raw_value )
				: $raw_value;
			if ( null === $sanitised ) {
				$rejected[] = $id;
				continue;
			}
			SettingsKeys::set_path( $stored, (string) $entry['path'], $sanitised );
			$written[] = $id;
		}
		update_option( self::OPTION_KEY, $stored, true );
		$this->cached = $stored;
		return array(
			'written'  => $written,
			'rejected' => $rejected,
		);
	}
	public function form_settings_defaults(): array {
		$defaults = $this->resolved()['defaults'] ?? array();
		if ( ! is_array( $defaults ) ) {
			return array();
		}
		unset( $defaults['display_mode'], $defaults['submission_mode'] );
		return $defaults;
	}
	public function default_display_mode(): string {
		return (string) $this->get( 'default_display_mode' );
	}
	public function remove_data_on_uninstall(): bool {
		return (bool) $this->get( 'remove_data_on_uninstall' );
	}
	public function price_format_use_wc(): bool {
		return (bool) $this->get( 'price_format_use_wc' );
	}
	public function price_currency_pos(): string {
		return (string) $this->get( 'price_currency_pos' );
	}
	public function price_decimals(): int {
		return (int) $this->get( 'price_decimals' );
	}
	public function price_decimal_sep(): string {
		return (string) $this->get( 'price_decimal_sep' );
	}
	public function price_thousand_sep(): string {
		return (string) $this->get( 'price_thousand_sep' );
	}
	public function data_retention_days(): int {
		return (int) $this->get( 'data_retention_days' );
	}
	public function browser_values(): array {
		return (array) apply_filters( 'blakol_cfw_settings_browser_values', $this->resolved(), $this );
	}
	public function show_credit(): bool {
		return true === $this->get( 'show_credit' );
	}
}
