<?php
/**
 * REST routes for the plugin's global Settings panel.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api;
use Blakol\Configurator\Settings\SettingsKeys;
use Blakol\Configurator\Settings\SettingsRepository;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;
defined( 'ABSPATH' ) || exit;
final class SettingsController {
	private SettingsRepository $settings;
	public function __construct( SettingsRepository $settings ) {
		$this->settings = $settings;
	}
	public function register(): void {
		add_action( 'rest_api_init', [ $this, 'register_routes' ] );
	}
	public function register_routes(): void {
		register_rest_route(
			RestController::NAMESPACE,
			'/settings',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'get_settings' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
				],
				[
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => [ $this, 'update_settings' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
				],
			]
		);
	}
	public function permission_manage_woocommerce( WP_REST_Request $request ): bool {
		unset( $request );
		return current_user_can( 'manage_woocommerce' );
	}
	public function get_settings( WP_REST_Request $request ): WP_REST_Response {
		unset( $request );
		$catalogue = SettingsKeys::all();
		$meta      = array();
		foreach ( $catalogue as $id => $entry ) {
			$meta[ $id ] = array(
				'type'  => (string) $entry['type'],
				'scope' => (string) $entry['scope'],
				'enum'  => isset( $entry['enum'] ) ? array_values( $entry['enum'] ) : null,
			);
		}
		return rest_ensure_response(
			array(
				'values' => $this->settings->browser_values(),
				'keys'   => $meta,
			)
		);
	}
	public function update_settings( WP_REST_Request $request ) {
		$values = $request->get_param( 'values' );
		if ( ! is_array( $values ) ) {
			return new WP_Error(
				'blakol_cfw_invalid_settings',
				__( 'Invalid settings payload.', 'blakol-configurator' ),
				array( 'status' => 400 )
			);
		}
		$result = $this->settings->update( $values );
		return rest_ensure_response(
			array(
				'ok'       => true,
				'written'  => $result['written'],
				'rejected' => $result['rejected'],
				'values'   => $this->settings->browser_values(),
			)
		);
	}
}
